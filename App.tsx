import './src/services/GeofenceTask';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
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
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import RootNavigator from './src/navigation/RootNavigator';
import OpeningScreen from './src/screens/OpeningScreen';
import {
  flushPendingNavigation,
  navigationRef,
} from './src/navigation/navigationRef';
import { initDatabase } from './src/db/database';
import { AzkarProgressService } from './src/services/AzkarProgressService';
import { NotificationService } from './src/services/NotificationService';
import { useSettings } from './src/store/useSettings';
import { useReminders } from './src/store/useReminders';
import { useStore } from './src/store/useStore';
import { lightColors } from './src/theme/colors';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { fontFamilies, typography } from './src/theme/typography';

// Keep the native splash screen visible until database and font loading finish.
void SplashScreen.preventAutoHideAsync();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function AppContent() {
  const { colors, mode } = useTheme();
  const [isReady, setIsReady] = useState<boolean>(false);
  const [showOpening, setShowOpening] = useState<boolean>(true);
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
  const hasHiddenSplashRef = useRef<boolean>(false);

  useEffect(() => {
    let dbInitialized = false;
    try {
      initDatabase();
      AzkarProgressService.cleanupOldLogs();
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

    const appStateSubscription = AppState.addEventListener(
      'change',
      (nextState) => {
        if (nextState === 'active' && dbInitialized) {
          useStore.getState().loadToday();
        }
      }
    );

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
      appStateSubscription.remove();
      NotificationService.cleanup();
    };
  }, []);

  const isAppReady = Boolean(initError) || (isReady && (fontsLoaded || Boolean(fontError)));

  useEffect(() => {
    if (!isAppReady || hasHiddenSplashRef.current) {
      return;
    }
    hasHiddenSplashRef.current = true;
    void SplashScreen.hideAsync();
  }, [isAppReady]);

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

  const handleOpeningFinish = useCallback(() => {
    setShowOpening(false);
  }, []);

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
      <View style={styles.openingBackdrop}>
        <StatusBar style="light" />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <NavigationContainer
        ref={navigationRef}
        onReady={flushPendingNavigation}
        theme={navigationTheme}
      >
        <StatusBar style={showOpening ? 'light' : statusBarStyle} />
        <RootNavigator />
      </NavigationContainer>
      {showOpening ? <OpeningScreen onFinish={handleOpeningFinish} /> : null}
    </View>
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
  root: {
    flex: 1,
  },
  openingBackdrop: {
    flex: 1,
    backgroundColor: lightColors.primary,
  },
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
