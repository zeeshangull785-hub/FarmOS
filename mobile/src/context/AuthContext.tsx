import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, ApiError, setUnauthorizedHandler } from '../api/client';
import { config } from '../config';
import { tokenStore } from '../storage/tokenStore';
import { LoginResult, User } from '../types';

export interface RegisterPayload {
  name: string;
  farm_name?: string;
  username: string;
  email: string;
  password: string;
  password_confirmation: string;
}

export interface RegisterVerificationResult {
  requires_verification: boolean;
  email: string;
  verification_token: string;
  expires_at: string;
  dev_verification_code?: string;
}

type AuthState = {
  user: User | null;
  loading: boolean;
  notice: string | null;
  login: (login: string, password: string, rememberMe?: boolean) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<RegisterVerificationResult>;
  verifyEmail: (email: string, code: string, verificationToken: string) => Promise<void>;
  resendVerification: (email: string) => Promise<{ verification_token?: string; dev_verification_code?: string }>;
  changePassword: (password: string, passwordConfirmation: string, currentPassword?: string) => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthState>(null as unknown as AuthState);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const userRef = useRef<User | null>(null);
  userRef.current = user;

  const clearLocal = useCallback(async (msg: string | null) => {
    await tokenStore.clear();
    setUser(null);
    setNotice(msg);
  }, []);

  // Restore session on launch; server validates the token.
  useEffect(() => {
    setUnauthorizedHandler((code) =>
      clearLocal(code === 'ADMIN_SESSION_EXPIRED' ? 'Your Admin session ended. Please sign in again.' : 'Session expired. Please sign in again.'),
    );
    (async () => {
      try {
        if (await tokenStore.get()) setUser(await api<User>('/auth/me'));
      } catch {
        /* handler already cleared on 401; network errors leave logged-out state */
      } finally {
        setLoading(false);
      }
    })();
  }, [clearLocal]);

  // Admin lock heartbeat.
  useEffect(() => {
    if (user?.role !== 'admin') return;
    const id = setInterval(() => api('/auth/heartbeat', { method: 'POST' }).catch(() => {}), config.heartbeatMs);
    return () => clearInterval(id);
  }, [user]);

  const login = async (loginName: string, password: string, rememberMe = true) => {
    const res = await api<LoginResult>('/auth/login', {
      method: 'POST',
      body: { login: loginName, password, remember_me: rememberMe, device_name: 'android' },
      auth: false,
    });
    await tokenStore.set(res.token);
    if (rememberMe) {
      await tokenStore.setSavedLogin(loginName);
      await tokenStore.setSavedPassword(password);
    } else {
      await tokenStore.clearSavedLogin();
      await tokenStore.clearSavedPassword();
    }
    setNotice(null);
    setUser(res.user);
  };

  const register = async (payload: RegisterPayload): Promise<RegisterVerificationResult> => {
    return api<RegisterVerificationResult>('/auth/register', {
      method: 'POST',
      body: { ...payload, device_name: 'android' },
      auth: false,
    });
  };

  const verifyEmail = async (email: string, code: string, verificationToken: string) => {
    const res = await api<LoginResult>('/auth/verify-email', {
      method: 'POST',
      body: { email, code, verification_token: verificationToken, device_name: 'android' },
      auth: false,
    });
    await tokenStore.set(res.token);
    setNotice(null);
    setUser(res.user);
  };

  const resendVerification = async (email: string) => {
    return api<{ verification_token?: string; dev_verification_code?: string }>('/auth/resend-verification', {
      method: 'POST',
      body: { email },
      auth: false,
    });
  };

  const changePassword = async (password: string, passwordConfirmation: string, currentPassword?: string) => {
    const res = await api<{ user: User }>('/auth/change-password', {
      method: 'POST',
      body: {
        password,
        password_confirmation: passwordConfirmation,
        ...(currentPassword ? { current_password: currentPassword } : {}),
      },
    });
    setUser(res.user);
  };

  const logout = async () => {
    try {
      await api('/auth/logout', { method: 'POST' }); // releases the Admin lock on the server
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
    }
    await clearLocal(null);
  };

  return (
    <Ctx.Provider value={{ user, loading, notice, login, register, verifyEmail, resendVerification, changePassword, logout }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
