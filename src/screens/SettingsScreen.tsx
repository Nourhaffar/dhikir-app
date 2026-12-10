import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  BellRinging,
  CaretLeft,
  Code,
  MapPin,
  MapPinArea,
} from 'phosphor-react-native';
import Header from '../components/Header';
import type { SettingsStackParamList } from '../navigation/types';
import {
  getAddressesWithNotificationCount,
  type AddressWithNotificationCount,
} from '../services/LocationDB';
import { useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_ACCENT_CONTAINER = '#FFEFCE';
const PALETTE_ON_ACCENT_CONTAINER = '#3D2E00';
const PALETTE_SURFACE_MUTED = '#F4F0E8';
const PALETTE_ON_SURFACE_SECONDARY = '#484741';

function formatAddressCountLabel(count: number): string {
  const ar = toArabicDigits(count);
  if (count === 1) return 'عنوان واحد';
  if (count === 2) return 'عنوانان';
  if (count <= 10) return `${ar} عناوين`;
  return `${ar} عنواناً`;
}

function formatAddressesSubtitle(
  addresses: AddressWithNotificationCount[]
): string {
  if (addresses.length === 0) {
    return 'لا توجد عناوين محفوظة بعد • اضغط للإضافة';
  }

  const previewNames = addresses
    .slice(0, 3)
    .map((item) => item.name.trim())
    .filter((name) => name.length > 0)
    .join('، ');
  const countLabel = formatAddressCountLabel(addresses.length);

  return previewNames.length > 0 ? `${previewNames} • ${countLabel}` : countLabel;
}

export function SettingsScreen() {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );

  const navigation =
    useNavigation<NativeStackNavigationProp<SettingsStackParamList>>();

  const haptics = useSettings((state) => state.haptics);
  const locationCity = useSettings((state) => state.locationCity);
  const setSetting = useSettings((state) => state.setSetting);

  const vibrationEnabled = haptics === 'true';

  const [refreshingLocation, setRefreshingLocation] = useState<boolean>(false);
  const [addresses, setAddresses] = useState<AddressWithNotificationCount[]>(
    []
  );

  const triggerToggleHaptic = useCallback(() => {
    if (vibrationEnabled) {
      void Haptics.selectionAsync();
    }
  }, [vibrationEnabled]);

  const refreshAddresses = useCallback(() => {
    try {
      setAddresses(getAddressesWithNotificationCount());
    } catch {
      setAddresses([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshAddresses();
    }, [refreshAddresses])
  );

  const handleRefreshLocation = useCallback(async () => {
    if (refreshingLocation) {
      return;
    }

    triggerToggleHaptic();
    setRefreshingLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'إذن الموقع',
          'يرجى السماح بالوصول إلى الموقع لحساب مواقيت الصلاة بدقة.'
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const { latitude, longitude } = position.coords;
      let locationLabel = locationCity;

      try {
        const places = await Location.reverseGeocodeAsync({
          latitude,
          longitude,
        });
        const first = places[0];
        const parts = [first?.city ?? first?.subregion, first?.country].filter(
          Boolean
        );
        if (parts.length > 0) {
          locationLabel = parts.join('، ');
        }
      } catch {
        // Keep previous label if reverse geocoding is unavailable
      }

      setSetting('locationCity', locationLabel);
      setSetting('locationLatitude', String(latitude));
      setSetting('locationLongitude', String(longitude));
    } catch {
      Alert.alert('تنبيه', 'تعذر تحديث الموقع الحالي الآن.');
    } finally {
      setRefreshingLocation(false);
    }
  }, [locationCity, refreshingLocation, setSetting, triggerToggleHaptic]);

  const addressesSubtitle = useMemo(
    () => formatAddressesSubtitle(addresses),
    [addresses]
  );

  return (
    <View style={[styles.container, colorStyles.container]}>
      <Header
        title="الإعدادات"
        subtitle="تخصيص التذكيرات، الإشعارات، ومواقيت الصلاة"
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Notification Management Link Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
            إدارة الإشعارات
          </Text>
          <TouchableOpacity
            onPress={() => {
              triggerToggleHaptic();
              navigation.navigate('NotificationManagement');
            }}
            activeOpacity={0.8}
            style={[styles.navCard, colorStyles.card]}
            accessibilityRole="button"
            accessibilityLabel="إدارة التذكيرات المجدولة"
          >
            <View style={styles.cardLeftGroup}>
              <View style={[styles.iconBox, colorStyles.primaryIconBox]}>
                <BellRinging
                  size={20}
                  weight="duotone"
                  color={isDark ? colors.primaryLight : colors.primary}
                />
              </View>
              <View style={styles.cardTextGroup}>
                <Text style={[styles.cardTitle, colorStyles.cardTitle]}>
                  إدارة التذكيرات المجدولة
                </Text>
                <Text
                  style={[styles.cardSubtitle, colorStyles.cardSubtitle]}
                  numberOfLines={1}
                >
                  التنبيهات، التفاعل، وتذكيرات الأذكار
                </Text>
              </View>
            </View>
            <CaretLeft size={18} weight="bold" color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Location Setting for Prayer Times */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
            مواقيت الصلاة
          </Text>
          <TouchableOpacity
            onPress={() => void handleRefreshLocation()}
            activeOpacity={0.8}
            disabled={refreshingLocation}
            style={[styles.navCard, colorStyles.card]}
            accessibilityRole="button"
            accessibilityLabel="تحديث الموقع الحالي"
          >
            <View style={styles.cardLeftGroup}>
              <View style={[styles.iconBox, colorStyles.primaryIconBox]}>
                <MapPin
                  size={20}
                  weight="duotone"
                  color={isDark ? colors.primaryLight : colors.primary}
                />
              </View>
              <View style={styles.cardTextGroup}>
                <Text style={[styles.cardTitle, colorStyles.cardTitle]}>
                  الموقع الحالي
                </Text>
                <Text
                  style={[styles.cardSubtitle, colorStyles.cardSubtitle]}
                  numberOfLines={1}
                >
                  {locationCity}
                </Text>
              </View>
            </View>
            {refreshingLocation ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <CaretLeft size={18} weight="bold" color={colors.textMuted} />
            )}
          </TouchableOpacity>
        </View>

        {/* Addresses Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
            العناوين
          </Text>
          <TouchableOpacity
            onPress={() => {
              triggerToggleHaptic();
              navigation.navigate('SavedAddresses');
            }}
            activeOpacity={0.8}
            style={[styles.navCard, colorStyles.card]}
            accessibilityRole="button"
            accessibilityLabel="العناوين المحفوظة"
          >
            <View style={styles.cardLeftGroup}>
              <View style={[styles.iconBox, colorStyles.accentIconBox]}>
                <MapPinArea
                  size={20}
                  weight="duotone"
                  color={isDark ? colors.gold : PALETTE_ON_ACCENT_CONTAINER}
                />
              </View>
              <View style={styles.cardTextGroup}>
                <Text style={[styles.cardTitle, colorStyles.cardTitle]}>
                  العناوين المحفوظة
                </Text>
                <Text
                  style={[styles.cardSubtitle, colorStyles.cardSubtitle]}
                  numberOfLines={1}
                >
                  {addressesSubtitle}
                </Text>
              </View>
            </View>
            <CaretLeft size={18} weight="bold" color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Dev Tools Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
            أدوات المطور
          </Text>
          <TouchableOpacity
            onPress={() => {
              triggerToggleHaptic();
              navigation.navigate('DevTools');
            }}
            activeOpacity={0.8}
            style={[styles.navCard, colorStyles.card]}
            accessibilityRole="button"
            accessibilityLabel="أدوات المطور"
          >
            <View style={styles.cardLeftGroup}>
              <View style={[styles.iconBox, colorStyles.mutedIconBox]}>
                <Code
                  size={20}
                  weight="duotone"
                  color={
                    isDark ? colors.textMuted : PALETTE_ON_SURFACE_SECONDARY
                  }
                />
              </View>
              <View style={styles.cardTextGroup}>
                <Text style={[styles.cardTitle, colorStyles.cardTitle]}>
                  أدوات المطور
                </Text>
                <Text
                  style={[styles.cardSubtitle, colorStyles.cardSubtitle]}
                  numberOfLines={1}
                >
                  خيارات الفحص والتجربة والمعاينة
                </Text>
              </View>
            </View>
            <CaretLeft size={18} weight="bold" color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* About Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
            عن التطبيق
          </Text>
          <View style={[styles.aboutCard, colorStyles.card]}>
            <View style={styles.aboutHeaderRow}>
              <Text style={[styles.aboutAppName, colorStyles.aboutAppName]}>
                تطبيق ذكر
              </Text>
              <Text style={[styles.aboutVersion, colorStyles.cardSubtitle]}>
                الإصدار ١.٠.١
              </Text>
            </View>
            <Text style={[styles.aboutDescription, colorStyles.cardSubtitle]}>
              رفيقك اليومي الهادئ للأذكار الصحيحة، الاستغفار، ومتابعة مواقيت
              الصلاة.
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

export default SettingsScreen;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const surfaceMuted = isDark ? '#1A2B23' : PALETTE_SURFACE_MUTED;
  const primaryContainer = isDark ? '#172C22' : PALETTE_PRIMARY_CONTAINER;
  const accentContainer = isDark ? '#33290D' : PALETTE_ACCENT_CONTAINER;
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;
  const sectionHeadingColor = isDark
    ? colors.textMuted
    : PALETTE_ON_SURFACE_SECONDARY;

  return StyleSheet.create({
    container: {
      backgroundColor: colors.background,
    },
    sectionHeading: {
      color: sectionHeadingColor,
    },
    card: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    primaryIconBox: {
      backgroundColor: primaryContainer,
    },
    accentIconBox: {
      backgroundColor: accentContainer,
    },
    mutedIconBox: {
      backgroundColor: surfaceMuted,
    },
    cardTitle: {
      color: colors.text,
    },
    cardSubtitle: {
      color: colors.textMuted,
    },
    aboutAppName: {
      color: accentPrimary,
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
  sectionHeading: {
    ...typography.headlineSm,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  navCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  cardLeftGroup: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardTextGroup: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  cardTitle: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  cardSubtitle: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  aboutCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 6,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  aboutHeaderRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  aboutAppName: {
    ...typography.headlineSm,
    writingDirection: 'rtl',
  },
  aboutVersion: {
    ...typography.labelSm,
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
  aboutDescription: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
