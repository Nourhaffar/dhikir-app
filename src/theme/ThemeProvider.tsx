import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { useSettings } from '../store/useSettings';
import { darkColors, lightColors, type ThemeColors } from './colors';

export type ResolvedThemeMode = 'light' | 'dark';

export interface ThemeContextValue {
  colors: ThemeColors;
  mode: ResolvedThemeMode;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const themeMode = useSettings((state) => state.themeMode);
  const setSetting = useSettings((state) => state.setSetting);
  const systemColorScheme = useColorScheme();

  const mode: ResolvedThemeMode = useMemo(() => {
    if (themeMode === 'system') {
      return systemColorScheme === 'dark' ? 'dark' : 'light';
    }
    return themeMode;
  }, [systemColorScheme, themeMode]);

  const colors = useMemo<ThemeColors>(
    () => (mode === 'dark' ? darkColors : lightColors),
    [mode]
  );

  const toggle = useCallback(() => {
    const nextMode: ResolvedThemeMode = mode === 'dark' ? 'light' : 'dark';
    setSetting('themeMode', nextMode);
  }, [mode, setSetting]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors,
      mode,
      toggle,
    }),
    [colors, mode, toggle]
  );

  return (
    <ThemeContext.Provider value={value}>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {children}
      </View>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
