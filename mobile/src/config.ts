import { Platform } from 'react-native';

/**
 * Development: the app asks the Metro dev server it was loaded from (the same host/port the phone
 * already reaches) and uses it as an API proxy (see metro.config.js -> /api/* is forwarded to Laravel).
 * This works on a real phone, Android emulator and web without any IP or firewall configuration.
 *
 * Staging / production: set EXPO_PUBLIC_API_URL to the HTTPS API base URL.
 */
function metroApiBase(): string | null {
  if (!__DEV__) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const getDevServer = require('react-native/Libraries/Core/Devtools/getDevServer').default;
    const info = getDevServer();
    if (!info?.bundleLoadedFromServer) return null;
    return `${String(info.url).replace(/\/$/, '')}/api/v1`;
  } catch {
    return null;
  }
}

const FALLBACK_DEV = Platform.OS === 'android' ? 'http://10.0.2.2:8000/api/v1' : 'http://localhost:8000/api/v1';

export const config = {
  // In development the Metro proxy always wins, so a stale/old EXPO_PUBLIC_API_URL (e.g. from a .env file or
  // the shell) can never point the app at an unreachable address. Production builds use EXPO_PUBLIC_API_URL.
  apiBaseUrl: metroApiBase() || process.env.EXPO_PUBLIC_API_URL || FALLBACK_DEV,
  heartbeatMs: 40_000, // must be well below FARMOS_ADMIN_LOCK_TTL_SECONDS (120s)
};
