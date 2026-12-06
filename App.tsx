import './src/services/GeofenceTask';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  Cairo_400Regular,
  Cairo_500Medium,
  Cairo_600SemiBold,
  Cairo_700Bold,
} from '@expo-google-fonts/cairo';
import {
  Tajawal_400Regular,
  Tajawal_500Medium,
  Tajawal_700Bold,
} from '@expo-google-fonts/tajawal';
import { useFonts } from 'expo-font';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type Theme as NavigationTheme,
} from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import RootNavigator from './src/navigation/RootNavigator';
import {
  flushPendingNavigation,
  navigationRef,
} from './src/navigation/navigationRef';
import { initDatabase } from './src/db/database';
import { NotificationService } from './src/services/NotificationService';
import { useSettings } from './src/store/useSettings';
import { useReminders } from './src/store/useReminders';
import { useStore } from './src/store/useStore';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { fontFamilies, typography } from './src/theme/typography';

function AppContent() {
  const { colors, mode } = useTheme();
  const [isReady, setIsReady] = useState<boolean>(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [fontsLoaded, fontError] = useFonts({
    Cairo_400Regular,
    Cairo_500Medium,
    Cairo_600SemiBold,
    Cairo_700Bold,
    Tajawal_400Regular,
    Tajawal_500Medium,
    Tajawal_700Bold,
  });

  useEffect(() => {
    let dbInitialized = false;
    try {
      initDatabase();
      useStore.getState().loadToday();
      useSettings.getState().loadSettings();
      useReminders.getState().loadReminders();
      dbInitialized = true;
      setIsReady(true);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'تعذر تهيئة قاعدة البيانات';
      setInitError(message);
    }

    let isMounted = true;

    const initNotificationsAndPermissions = async (): Promise<void> => {
      await NotificationService.init();
      if (!isMounted) {
        return;
      }
      await NotificationService.registerNotificationCategoriesAsync();
      await NotificationService.requestNotificationPermissionsAsync();
      await NotificationService.requestLocationPermissionsAsync();
      if (dbInitialized && isMounted) {
        await NotificationService.syncGeofences();
      }
    };

    void initNotificationsAndPermissions();

    return () => {
      isMounted = false;
      NotificationService.cleanup();
    };
  }, []);

  const statusBarStyle = mode === 'dark' ? 'light' : 'dark';

  const navigationTheme = useMemo<NavigationTheme>(() => {
    const baseTheme = mode === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...baseTheme,
      dark: mode === 'dark',
      colors: {
        ...baseTheme.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.card,
        text: colors.text,
        border: colors.border,
        notification: colors.gold,
      },
      fonts: {
        regular: {
          fontFamily: fontFamilies.cairoRegular,
          fontWeight: 'normal',
        },
        medium: {
          fontFamily: fontFamilies.cairoMedium,
          fontWeight: 'normal',
        },
        bold: {
          fontFamily: fontFamilies.cairoSemiBold,
          fontWeight: 'normal',
        },
        heavy: {
          fontFamily: fontFamilies.cairoBold,
          fontWeight: 'normal',
        },
      },
    };
  }, [colors, mode]);

  if (initError) {
    return (
      <View
        style={[
          styles.centerContainer,
          { backgroundColor: colors.background },
        ]}
      >
        <StatusBar style={statusBarStyle} />
        <Text style={[styles.errorText, { color: colors.text }]}>
          {initError}
        </Text>
      </View>
    );
  }

  if (!isReady || (!fontsLoaded && !fontError)) {
    return (
      <View
        style={[
          styles.centerContainer,
          { backgroundColor: colors.background },
        ]}
      >
        <StatusBar style={statusBarStyle} />
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={flushPendingNavigation}
      theme={navigationTheme}
    >
      <StatusBar style={statusBarStyle} />
      <RootNavigator />
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppContent />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorText: {
    ...typography.bodyLg,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
});
