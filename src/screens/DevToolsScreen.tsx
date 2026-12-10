import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from '@react-navigation/native';
import {
  Database,
  DeviceMobile,
  MapPin,
  Moon,
  NavigationArrow,
  Palette,
  PaperPlaneTilt,
  Sun,
  Timer,
  Trash,
  Wrench,
  type Icon as PhosphorIcon,
} from 'phosphor-react-native';
import Header from '../components/Header';
import { db } from '../db/database';
import { getAllAddresses } from '../services/LocationDB';
import { NotificationService } from '../services/NotificationService';
import { type ThemeMode, useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

const PALETTE_SURFACE_MUTED = '#F4F0E8';

const MOCK_MOSQUE_GEOFENCE = {
  latitude: 24.7136,
  longitude: 46.6753,
  radius: 200,
  title: 'تذكير المسجد والذكر',
  body: 'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ - حافظ على ذكر الله.',
} as const;

const THEME_OPTIONS: ReadonlyArray<{
  mode: ThemeMode;
  label: string;
  icon: PhosphorIcon;
}> = [
  { mode: 'light', label: 'فاتح', icon: Sun },
  { mode: 'dark', label: 'داكن', icon: Moon },
  { mode: 'system', label: 'النظام', icon: DeviceMobile },
];

export function DevToolsScreen() {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );

  const themeMode = useSettings((state) => state.themeMode);
  const haptics = useSettings((state) => state.haptics);
  const locationLatitude = useSettings((state) => state.locationLatitude);
  const locationLongitude = useSettings((state) => state.locationLongitude);
  const setSetting = useSettings((state) => state.setSetting);

  const vibrationEnabled = haptics === 'true';

  const [startingLocationReminder, setStartingLocationReminder] =
    useState<boolean>(false);
  const [locationReminderActive, setLocationReminderActive] =
    useState<boolean>(false);
  const [errorLogCount, setErrorLogCount] = useState<number>(0);
  const [activeNotifCount, setActiveNotifCount] = useState<number>(0);

  const triggerHaptic = useCallback(() => {
    if (vibrationEnabled) {
      void Haptics.selectionAsync();
    }
  }, [vibrationEnabled]);

  const refreshDiagnostics = useCallback(() => {
    try {
      const errRow = db.getFirstSync<{ count: number }>(
        'SELECT COUNT(*) AS count FROM "Error_logs"'
      );
      setErrorLogCount(errRow?.count ?? 0);
    } catch {
      setErrorLogCount(0);
    }

    try {
      const notifRow = db.getFirstSync<{ count: number }>(
        'SELECT COUNT(*) AS count FROM notification WHERE status = 1'
      );
      setActiveNotifCount(notifRow?.count ?? 0);
    } catch {
      setActiveNotifCount(0);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshDiagnostics();
    }, [refreshDiagnostics])
  );

  useEffect(() => {
    let active = true;
    void NotificationService.isLocationTrackingActive().then((isTracking) => {
      if (active) {
        setLocationReminderActive(isTracking);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectThemeMode = useCallback(
    (nextMode: ThemeMode) => {
      triggerHaptic();
      setSetting('themeMode', nextMode);
    },
    [setSetting, triggerHaptic]
  );

  const handleTestImmediateNotification = useCallback(async () => {
    triggerHaptic();
    try {
      if (Platform.OS === 'web') {
        Alert.alert('غير مدعوم', 'الإشعارات المحلية غير مدعومة على المتصفح.');
        return;
      }

      await NotificationService.presentImmediateNotification(
        'إشعار تجريبي',
        'هذا إشعار فوري للتأكد من أن النظام يعمل'
      );
    } catch {
      Alert.alert('خطأ', 'تعذر إرسال الإشعار التجريبي الفوري.');
    }
  }, [triggerHaptic]);

  const handleTestDelayedNotification = useCallback(async () => {
    triggerHaptic();
    try {
      if (Platform.OS === 'web') {
        Alert.alert('غير مدعوم', 'الإشعارات المحلية غير مدعومة على المتصفح.');
        return;
      }

      const scheduledId = await NotificationService.scheduleNotification({
        title: 'إشعار مجدول',
        body: 'سيظهر هذا الإشعار بعد دقيقة واحدة',
        type: 'interval',
        trigger: { seconds: 60, repeats: false },
      });

      if (scheduledId) {
        Alert.alert('تمت الجدولة', 'سيظهر الإشعار التجريبي بعد دقيقة واحدة.');
      }
    } catch {
      Alert.alert('خطأ', 'تعذر جدولة الإشعار التجريبي.');
    }
  }, [triggerHaptic]);

  const handleEnableLocationReminder = useCallback(async () => {
    if (startingLocationReminder) {
      return;
    }

    triggerHaptic();
    setStartingLocationReminder(true);
    try {
      const parsedLat = Number(locationLatitude);
      const parsedLng = Number(locationLongitude);
      const latitude = Number.isFinite(parsedLat)
        ? parsedLat
        : MOCK_MOSQUE_GEOFENCE.latitude;
      const longitude = Number.isFinite(parsedLng)
        ? parsedLng
        : MOCK_MOSQUE_GEOFENCE.longitude;

      const started = await NotificationService.startLocationTracking(
        latitude,
        longitude,
        MOCK_MOSQUE_GEOFENCE.radius,
        MOCK_MOSQUE_GEOFENCE.title,
        MOCK_MOSQUE_GEOFENCE.body
      );

      if (started) {
        setLocationReminderActive(true);
        Alert.alert(
          'تذكير الموقع',
          'تم تفعيل تذكير الموقع بنجاح عند الاقتراب من الإحداثيات المحددة.'
        );
      }
    } finally {
      setStartingLocationReminder(false);
    }
  }, [
    locationLatitude,
    locationLongitude,
    startingLocationReminder,
    triggerHaptic,
  ]);

  const handleSimulateGeofenceEntry = useCallback(async () => {
    triggerHaptic();
    try {
      if (Platform.OS === 'web') {
        Alert.alert('غير مدعوم', 'الإشعارات المحلية غير مدعومة على المتصفح.');
        return;
      }

      const savedAddresses = getAllAddresses();
      const firstAddress = savedAddresses[0];
      if (!firstAddress) {
        Alert.alert(
          'لا توجد مواقع محفوظة',
          'يرجى إضافة موقع من شاشة "العناوين المحفوظة" أولاً لتجربة محاكاة الدخول.'
        );
        return;
      }

      const linkedAzkar = NotificationService.getNotificationsForAddress(
        firstAddress.address_id
      );
      if (linkedAzkar.length === 0) {
        Alert.alert(
          'لا توجد أذكار مرتبطة',
          `الموقع "${firstAddress.name}" لا يحتوي على أذكار مرتبطة في قاعدة البيانات.`
        );
        return;
      }

      const firstZikrText =
        linkedAzkar[0].text?.trim() || 'رطّب لسانك بذكر الله.';

      await NotificationService.presentImmediateNotification(
        `تذكير من موقع: ${firstAddress.name}`,
        firstZikrText
      );
    } catch {
      Alert.alert('خطأ', 'تعذر محاكاة إشعار الدخول للموقع.');
    }
  }, [triggerHaptic]);

  const handleClearErrorLogs = useCallback(() => {
    if (errorLogCount === 0) {
      return;
    }

    Alert.alert('مسح سجل الأخطاء', 'هل تريد حذف جميع سجلات الأخطاء؟', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'مسح',
        style: 'destructive',
        onPress: () => {
          triggerHaptic();
          try {
            db.runSync('DELETE FROM "Error_logs"');
            refreshDiagnostics();
          } catch {
            Alert.alert('خطأ', 'تعذر مسح سجل الأخطاء.');
          }
        },
      },
    ]);
  }, [errorLogCount, refreshDiagnostics, triggerHaptic]);

  return (
    <View style={[styles.container, colorStyles.container]}>
      <Header
        title="أدوات المطور"
        subtitle="خيارات الفحص والتجربة والمعاينة"
        showBack
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Theme Preview Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Palette size={20} weight="duotone" color={colors.primary} />
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              معاينة المظهر
            </Text>
          </View>
          <View style={[styles.cardGroup, colorStyles.cardGroup]}>
            <View style={styles.themeButtonsRow}>
              {THEME_OPTIONS.map((option) => {
                const isActive = themeMode === option.mode;
                const ThemeIcon = option.icon;
                return (
                  <TouchableOpacity
                    key={option.mode}
                    onPress={() => handleSelectThemeMode(option.mode)}
                    activeOpacity={0.8}
                    style={[
                      styles.themeButton,
                      colorStyles.themeButton,
                      isActive && colorStyles.themeButtonActive,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                  >
                    <ThemeIcon
                      size={18}
                      weight={isActive ? 'fill' : 'regular'}
                      color={isActive ? '#FFFFFF' : colors.text}
                    />
                    <Text
                      style={[
                        styles.themeButtonText,
                        colorStyles.themeButtonText,
                        isActive && colorStyles.themeButtonTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* Notification & Geofence Testing Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Wrench size={20} weight="duotone" color={colors.primary} />
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              اختبار التنبيهات والموقع
            </Text>
          </View>
          <View style={[styles.cardGroup, colorStyles.cardGroup]}>
            <TouchableOpacity
              onPress={() => void handleTestImmediateNotification()}
              activeOpacity={0.75}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="إشعار تجريبي (فوري)"
            >
              <View style={styles.rowLabelGroup}>
                <PaperPlaneTilt
                  size={20}
                  weight="duotone"
                  color={colors.primary}
                />
                <View style={styles.textGroup}>
                  <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                    إشعار تجريبي (فوري)
                  </Text>
                  <Text style={[styles.subtext, colorStyles.subtext]}>
                    إرسال إشعار فوري مع أزرار التفاعل
                  </Text>
                </View>
              </View>
              <View style={[styles.pill, colorStyles.pill]}>
                <Text style={[styles.pillText, colorStyles.pillText]}>
                  تجربة
                </Text>
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, colorStyles.divider]} />

            <TouchableOpacity
              onPress={() => void handleTestDelayedNotification()}
              activeOpacity={0.75}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="إشعار تجريبي (بعد دقيقة)"
            >
              <View style={styles.rowLabelGroup}>
                <Timer size={20} weight="duotone" color={colors.primary} />
                <View style={styles.textGroup}>
                  <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                    إشعار تجريبي (بعد دقيقة)
                  </Text>
                  <Text style={[styles.subtext, colorStyles.subtext]}>
                    جدولة إشعار محلي بعد ٦٠ ثانية
                  </Text>
                </View>
              </View>
              <View style={[styles.pill, colorStyles.pill]}>
                <Text style={[styles.pillText, colorStyles.pillText]}>
                  ٦٠ ث
                </Text>
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, colorStyles.divider]} />

            <TouchableOpacity
              onPress={() => void handleEnableLocationReminder()}
              activeOpacity={0.8}
              disabled={startingLocationReminder}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="تفعيل تذكير الموقع"
            >
              <View style={styles.rowLabelGroup}>
                <MapPin
                  size={20}
                  weight={locationReminderActive ? 'fill' : 'regular'}
                  color={
                    locationReminderActive ? colors.primary : colors.textMuted
                  }
                />
                <View style={styles.textGroup}>
                  <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                    تفعيل تذكير الموقع
                  </Text>
                  <Text style={[styles.subtext, colorStyles.subtext]}>
                    {locationReminderActive
                      ? 'مفعّل • تنبيه تلقائي عند دخول النطاق (٢٠٠ م)'
                      : 'تجربة التذكير الجغرافي عند الوصول للمسجد'}
                  </Text>
                </View>
              </View>
              {startingLocationReminder ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <View
                  style={[
                    styles.actionBadge,
                    locationReminderActive
                      ? colorStyles.actionBadgeActive
                      : colorStyles.actionBadge,
                  ]}
                >
                  <Text
                    style={[
                      styles.actionBadgeText,
                      locationReminderActive
                        ? colorStyles.actionBadgeTextActive
                        : colorStyles.actionBadgeText,
                    ]}
                  >
                    {locationReminderActive ? 'مفعّل' : 'تفعيل'}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <View style={[styles.divider, colorStyles.divider]} />

            <TouchableOpacity
              onPress={() => void handleSimulateGeofenceEntry()}
              activeOpacity={0.75}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="اختبار الموقع (محاكاة الدخول)"
            >
              <View style={styles.rowLabelGroup}>
                <NavigationArrow
                  size={20}
                  weight="duotone"
                  color={colors.primary}
                />
                <View style={styles.textGroup}>
                  <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                    اختبار الموقع (محاكاة الدخول)
                  </Text>
                  <Text style={[styles.subtext, colorStyles.subtext]}>
                    اختبار ربط قاعدة البيانات وإشعار أول موقع محفوظ
                  </Text>
                </View>
              </View>
              <View style={[styles.pill, colorStyles.pill]}>
                <Text style={[styles.pillText, colorStyles.pillText]}>
                  محاكاة
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* Diagnostics Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Database size={20} weight="duotone" color={colors.primary} />
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              معلومات الفحص
            </Text>
          </View>
          <View style={[styles.cardGroup, colorStyles.cardGroup]}>
            <View style={styles.row}>
              <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                إحداثيات الموقع
              </Text>
              <Text style={[styles.diagValue, colorStyles.subtext]}>
                {`${locationLatitude}، ${locationLongitude}`}
              </Text>
            </View>

            <View style={[styles.divider, colorStyles.divider]} />

            <View style={styles.row}>
              <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                التذكيرات النشطة في قاعدة البيانات
              </Text>
              <Text style={[styles.diagValue, colorStyles.pillText]}>
                {toArabicDigits(activeNotifCount)}
              </Text>
            </View>

            <View style={[styles.divider, colorStyles.divider]} />

            <View style={styles.row}>
              <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                سجل الأخطاء (Error_logs)
              </Text>
              <View style={styles.diagActions}>
                <Text style={[styles.diagValue, colorStyles.subtext]}>
                  {toArabicDigits(errorLogCount)}
                </Text>
                {errorLogCount > 0 ? (
                  <TouchableOpacity
                    onPress={handleClearErrorLogs}
                    hitSlop={8}
                    style={[styles.clearBtn, colorStyles.clearBtn]}
                    accessibilityRole="button"
                    accessibilityLabel="مسح سجل الأخطاء"
                  >
                    <Trash size={16} weight="regular" color={colors.danger} />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

export default DevToolsScreen;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const surfaceMuted = isDark ? '#1A2B23' : PALETTE_SURFACE_MUTED;
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;

  return StyleSheet.create({
    container: {
      backgroundColor: colors.background,
    },
    sectionHeading: {
      color: colors.textMuted,
    },
    cardGroup: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    themeButton: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    themeButtonActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    themeButtonText: {
      color: colors.text,
    },
    themeButtonTextActive: {
      color: '#FFFFFF',
    },
    rowLabel: {
      color: colors.text,
    },
    subtext: {
      color: colors.textMuted,
    },
    divider: {
      backgroundColor: colors.border,
    },
    pill: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    pillText: {
      color: accentPrimary,
    },
    actionBadge: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    actionBadgeActive: {
      backgroundColor: surfaceMuted,
      borderColor: colors.primary,
    },
    actionBadgeText: {
      color: '#FFFFFF',
    },
    actionBadgeTextActive: {
      color: accentPrimary,
    },
    clearBtn: {
      backgroundColor: isDark ? '#2B1618' : '#FEF2F2',
    },
  });
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 20,
  },
  section: {
    gap: 8,
  },
  sectionHeaderRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeading: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 17,
    lineHeight: 24,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  cardGroup: {
    borderRadius: 16,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
    overflow: 'hidden',
  },
  themeButtonsRow: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 10,
    padding: 12,
  },
  themeButton: {
    flex: 1,
    direction: 'rtl',
    flexDirection: 'row',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeButtonText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 15,
    writingDirection: 'rtl',
  },
  row: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  rowLabelGroup: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  textGroup: {
    flex: 1,
    gap: 2,
  },
  rowLabel: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  subtext: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 13,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  pillText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 12,
    writingDirection: 'rtl',
  },
  actionBadge: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  actionBadgeText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 13,
    writingDirection: 'rtl',
  },
  diagValue: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  diagActions: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clearBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
