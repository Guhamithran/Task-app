import React, { createContext, useContext, useState } from 'react';

export interface ThemePalette {
  mode: 'dark' | 'light';
  bg: string;
  card: string;
  cardAlt: string;
  inputBg: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  secondary: string;
  success: string;
  warning: string;
  danger: string;
}

const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  bg: '#0B0D12',
  card: '#131620',
  cardAlt: '#1A1F2E',
  inputBg: '#0B0D12',
  border: 'rgba(255,255,255,0.08)',
  text: '#F2F4F8',
  textSecondary: '#E2E8F0',
  textMuted: '#949DB2',
  accent: '#7C5CFF',
  secondary: '#3B82F6',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
};

const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  bg: '#F8FAFC',
  card: '#FFFFFF',
  cardAlt: '#F1F5F9',
  inputBg: '#F8FAFC',
  border: 'rgba(15,23,42,0.10)',
  text: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  accent: '#7C5CFF',
  secondary: '#2563EB',
  success: '#059669',
  warning: '#D97706',
  danger: '#DC2626',
};

interface ThemeContextValue {
  theme: 'dark' | 'light';
  colors: ThemePalette;
  setThemeMode: (mode: 'dark' | 'light') => void;
  lockNow: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  colors: DARK_PALETTE,
  setThemeMode: () => {},
  lockNow: () => {},
});

export function ThemeProvider({
  initialTheme = 'dark',
  onLockNow,
  children,
}: {
  initialTheme?: 'dark' | 'light';
  onLockNow?: () => void;
  children: React.ReactNode;
}) {
  const [theme, setTheme] = useState<'dark' | 'light'>(initialTheme);
  const colors = theme === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

  return (
    <ThemeContext.Provider
      value={{
        theme,
        colors,
        setThemeMode: setTheme,
        lockNow: onLockNow || (() => {}),
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
