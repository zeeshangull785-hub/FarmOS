import React, { createContext, useContext, useMemo, useState } from 'react';
import { darkTheme, lightTheme, Theme } from './theme';

type Ctx = { theme: Theme; toggle: () => void };
const ThemeCtx = createContext<Ctx>({ theme: darkTheme, toggle: () => {} });

/** Defaults to the approved dark forest-green FarmOS theme; user can toggle light/dark anytime. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<'dark' | 'light'>('dark');
  const value = useMemo(
    () => ({
      theme: mode === 'dark' ? darkTheme : lightTheme,
      toggle: () => setMode((m) => (m === 'dark' ? 'light' : 'dark')),
    }),
    [mode],
  );
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
