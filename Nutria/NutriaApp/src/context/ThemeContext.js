// src/context/ThemeContext.js
//
// Contexto de tema (claro/escuro). Persiste a escolha do usuário no AsyncStorage
// e expõe `colors` reativo — qualquer tela que use useTheme() re-renderiza
// automaticamente quando o tema muda.

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LIGHT_COLORS, DARK_COLORS } from '../theme';

const THEME_STORAGE_KEY = '@nutria:theme';
const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [isDark, setIsDark] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        if (saved === 'dark') setIsDark(true);
      } catch (err) {
        console.warn('ThemeContext.load:', err.message);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const toggleTheme = useCallback(() => {
    setIsDark(prev => {
      const next = !prev;
      AsyncStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light').catch(err =>
        console.warn('ThemeContext.save:', err.message)
      );
      return next;
    });
  }, []);

  const setTheme = useCallback((dark) => {
    setIsDark(dark);
    AsyncStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light').catch(err =>
      console.warn('ThemeContext.save:', err.message)
    );
  }, []);

  const colors = useMemo(() => (isDark ? DARK_COLORS : LIGHT_COLORS), [isDark]);

  const value = useMemo(() => ({ isDark, colors, toggleTheme, setTheme }), [isDark, colors, toggleTheme, setTheme]);

  // Evita flash de tema errado enquanto lê o AsyncStorage
  if (!loaded) return null;

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme deve ser usado dentro de <ThemeProvider>');
  return ctx;
}
