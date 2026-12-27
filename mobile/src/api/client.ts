import { config } from '../config';
import { tokenStore } from '../storage/tokenStore';
import { ApiEnvelope } from '../types';

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number, public errors: Record<string, string[]> = {}) {
    super(message);
  }
}

/** Extract the first backend field validation error if present, otherwise fall back to message. */
export function getApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const firstField = Object.values(err.errors ?? {})[0]?.[0];
    return firstField || err.message || fallback;
  }
  return fallback;
}

let onUnauthorized: (code: string) => void = () => {};
export const setUnauthorizedHandler = (fn: (code: string) => void) => (onUnauthorized = fn);

// Limit concurrent in-flight API calls so single-threaded dev servers (php artisan serve)
// never drop sockets when screens fire Promise.all() with many endpoints.
const MAX_CONCURRENT = 2;
let activeCount = 0;
const queue: (() => void)[] = [];

function acquireSlot(): Promise<void> {
  if (activeCount < MAX_CONCURRENT) {
    activeCount++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    queue.push(() => {
      activeCount++;
      resolve();
    });
  });
}

function releaseSlot(): void {
  activeCount = Math.max(0, activeCount - 1);
  const next = queue.shift();
  if (next) next();
}

async function fetchOnce(
  url: string,
  method: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    return await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function api<T>(
  path: string,
  opts: { method?: string; body?: unknown; auth?: boolean; headers?: Record<string, string> } = {},
): Promise<T> {
  const { method = 'GET', body, auth = true, headers: extraHeaders } = opts;
  const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json', ...extraHeaders };
  if (auth) {
    const token = await tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const url = `${config.apiBaseUrl}${path}`;
  const canRetry = method.toUpperCase() === 'GET';

  await acquireSlot();
  let res: Response;
  try {
    try {
      res = await fetchOnce(url, method, headers, body);
      if (canRetry && (res.status === 502 || res.status === 503 || res.status === 504)) {
        await new Promise((r) => setTimeout(r, 400));
        res = await fetchOnce(url, method, headers, body);
      }
    } catch (err: any) {
      if (canRetry && err?.name !== 'AbortError') {
        await new Promise((r) => setTimeout(r, 400));
        res = await fetchOnce(url, method, headers, body);
      } else {
        throw err;
      }
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new ApiError(
        'TIMEOUT',
        'Server took too long to respond. Please pull down to retry.',
        0,
      );
    }
    throw new ApiError(
      'NETWORK_ERROR',
      __DEV__
        ? `Cannot reach the server. Check your connection and try again.\n[dev] Tried: ${config.apiBaseUrl}${path}`
        : 'Cannot reach the server. Check your connection and try again.',
      0,
    );
  } finally {
    releaseSlot();
  }

  let json: ApiEnvelope<T> | null = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON response */
  }

  if (!res.ok || !json?.success) {
    const code = json?.code ?? 'HTTP_ERROR';
    // Expired/revoked token or lost Admin lock => force sign-out (login itself is excluded).
    if (auth && res.status === 401) onUnauthorized(code);
    throw new ApiError(code, json?.message || 'Request failed.', res.status, (json?.errors as any) ?? {});
  }
  return json.data;
}
