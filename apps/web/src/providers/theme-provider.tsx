'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Sun, Moon } from 'lucide-react';
import { useAuth } from './auth-provider';
import { Button } from '@/components/ui/button';

export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const STORAGE_KEY = 'texly-theme';

function applyThemeToDocument(theme: ResolvedTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
    root.setAttribute('data-theme', 'dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
    root.style.colorScheme = 'light';
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { updateUserSettings } = useAuth();
  const [theme] = useState<Theme>('dark');
  const [resolvedTheme] = useState<ResolvedTheme>('dark');

  // Enforce dark mode consistently across all routes and sessions
  useEffect(() => {
    applyThemeToDocument('dark');
    try {
      localStorage.setItem(STORAGE_KEY, 'dark');
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }, []);

  const setTheme = useCallback(
    (_newTheme: Theme) => {
      applyThemeToDocument('dark');
      try {
        localStorage.setItem(STORAGE_KEY, 'dark');
      } catch {
        // Ignore storage access errors in restricted environments
      }

      if (updateUserSettings) {
        updateUserSettings({ theme: 'dark' }).catch(() => {});
      }
    },
    [updateUserSettings],
  );

  const toggleTheme = useCallback(() => {
    applyThemeToDocument('dark');
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedTheme,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

const defaultThemeContext: ThemeContextValue = {
  theme: 'dark',
  resolvedTheme: 'dark',
  setTheme: () => {},
  toggleTheme: () => {},
};

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  return context ?? defaultThemeContext;
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, resolvedTheme, toggleTheme } = useTheme();

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={toggleTheme}
      className={`h-8 w-8 p-0 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 ${className ?? ''}`}
      title={`Toggle theme (currently ${theme})`}
      aria-label="Toggle dark mode"
      data-testid="theme-toggle"
    >
      {resolvedTheme === 'dark' ? (
        <Sun className="h-4 w-4 text-amber-400" />
      ) : (
        <Moon className="h-4 w-4 text-gray-600" />
      )}
    </Button>
  );
}
