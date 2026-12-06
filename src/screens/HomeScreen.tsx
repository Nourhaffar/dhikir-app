import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import {
  Bed,
  Clock,
  GearSix,
  HandsPraying,
  MoonStars,
  Sparkle,
  SunHorizon,
  type Icon as PhosphorIcon,
} from 'phosphor-react-native';
import AnimatedCounterText from '../components/AnimatedCounterText';
import Header from '../components/Header';
import IconButton from '../components/IconButton';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import { useSettings } from '../store/useSettings';
import { useStore } from '../store/useStore';
import type { RootTabParamList } from '../navigation/types';
import {
  formatArabicHijriDate,
  getNextPrayerInfo,
} from '../utils/prayerTimes';

interface QuickAzkarItem {
  id: string;
  label: string;
  category_id: number;
  icon: PhosphorIcon;
  variant: 'accent' | 'primary' | 'muted';
}

const QUICK_AZKAR_ITEMS: QuickAzkarItem[] = [
  {
    id: 'morning',
    label: 'صباح',
    category_id: 1,
    icon: SunHorizon,
    variant: 'accent',
  },
  {
    id: 'evening',
    label: 'مساء',
    category_id: 2,
    icon: MoonStars,
    variant: 'primary',
  },
  {
    id: 'sleep',
    label: 'نوم',
    category_id: 3,
    icon: Bed,
    variant: 'muted',
  },
  {
    id: 'prayer',
    label: 'بعد الصلاة',
    category_id: 4,
    icon: HandsPraying,
    variant: 'primary',
  },
];

// Stitch design system surface tints complementing src/theme/colors.ts
const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_ACCENT_CONTAINER = '#FFEFCE';
const PALETTE_ON_ACCENT_CONTAINER = '#3D2E00';
const PALETTE_SURFACE_MUTED = '#F4F0E8';

export function HomeScreen() {
  const { colors, mode } = useTheme();
  const colorStyles = useMemo(
    () => makeColorStyles(colors, mode === 'dark'),
    [colors, mode]
  );

  const navigation =
    useNavigation<BottomTabNavigationProp<RootTabParamList>>();

  const istigfar = useStore((state) => state.istigfar);
  const salawat = useStore((state) => state.salawat);
  const incrementIstigfar = useStore((state) => state.increment);
  const incrementSalawat = useStore((state) => state.incrementSalawat);

  const hapticsEnabled = useSettings((state) => state.haptics === 'true');
  const locationCity = useSettings((state) => state.locationCity);
  const locationLatitudeRaw = useSettings((state) => state.locationLatitude);
  const locationLongitudeRaw = useSettings((state) => state.locationLongitude);
  const setSetting = useSettings((state) => state.setSetting);

  const locationLatitude = useMemo(() => {
    const parsed = Number(locationLatitudeRaw);
    return Number.isFinite(parsed) ? parsed : 24.7136;
  }, [locationLatitudeRaw]);

  const locationLongitude = useMemo(() => {
    const parsed = Number(locationLongitudeRaw);
    return Number.isFinite(parsed) ? parsed : 46.6753;
  }, [locationLongitudeRaw]);

  const [now, setNow] = useState<Date>(() => new Date());

  const istigfarScale = useSharedValue(1);
  const istigfarGlowOpacity = useSharedValue(0);

  const istigfarAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: istigfarScale.value }],
  }));

  const istigfarGlowAnimatedStyle = useAnimatedStyle(() => ({
    opacity: istigfarGlowOpacity.value,
  }));

  // Update clock every second for the live next-prayer countdown
  useEffect(() => {
    const intervalId = setInterval(() => {
      setNow(new Date());
    }, 1000);

    return () => {
      clearInterval(intervalId);
    };
  }, []);

  // Resolve user location once on mount and persist to shared settings
  useEffect(() => {
    let isMounted = true;

    async function loadUserLocation() {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          return;
        }

        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        const { latitude, longitude } = position.coords;
        let resolvedCity = useSettings.getState().locationCity;

        try {
          const places = await Location.reverseGeocodeAsync({
            latitude,
            longitude,
          });
          const firstPlace = places[0];
          const cityName =
            firstPlace?.city ?? firstPlace?.subregion ?? firstPlace?.region;
          if (cityName) {
            resolvedCity = cityName;
          }
        } catch {
          // Keep fallback city label if reverse geocoding fails offline
        }

        if (isMounted) {
          setSetting('locationLatitude', String(latitude));
          setSetting('locationLongitude', String(longitude));
          setSetting('locationCity', resolvedCity);
        }
      } catch {
        // Keep stored coordinates if location services are unavailable
      }
    }

    void loadUserLocation();

    return () => {
      isMounted = false;
    };
  }, [setSetting]);

  const hijriDateText = useMemo(() => formatArabicHijriDate(now), [now]);

  const nextPrayer = useMemo(
    () => getNextPrayerInfo(now, locationLatitude, locationLongitude),
    [now, locationLatitude, locationLongitude]
  );

  const handleTapIstigfar = useCallback(() => {
    if (hapticsEnabled) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    istigfarScale.value = withSequence(
      withTiming(0.94, { duration: 120 }),
      withTiming(1, { duration: 120 })
    );
    istigfarGlowOpacity.value = 0.6;
    istigfarGlowOpacity.value = withTiming(0, { duration: 400 });
    incrementIstigfar();
  }, [
    hapticsEnabled,
    incrementIstigfar,
    istigfarGlowOpacity,
    istigfarScale,
  ]);

  const handleTapSalawat = useCallback(() => {
    if (hapticsEnabled) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    incrementSalawat();
  }, [hapticsEnabled, incrementSalawat]);

  const handleViewAllAzkar = useCallback(() => {
    navigation.navigate('Azkar', { screen: 'AzkarList' });
  }, [navigation]);

  const handleOpenQuickCategory = useCallback(
    (category_id: number) => {
      navigation.navigate('Azkar', {
        screen: 'AzkarDetail',
        params: { category_id },
      });
    },
    [navigation]
  );

  return (
    <View style={[styles.container, colorStyles.container]}>
      <Header
        title="الرئيسية"
        subtitle={hijriDateText}
        leftAction={
          <IconButton
            onPress={() => navigation.navigate('Settings')}
            accessibilityLabel="الإعدادات"
          >
            <GearSix size={20} weight="regular" color={colors.text} />
          </IconButton>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Prayer Times Card */}
        <View style={[styles.prayerCard, colorStyles.prayerCard]}>
          <View style={styles.prayerTopRow}>
            <View style={styles.prayerLabelGroup}>
              <Clock size={18} weight="duotone" color={colors.primary} />
              <Text
                style={[styles.prayerLabelText, colorStyles.prayerLabelText]}
              >
                الصلاة القادمة
              </Text>
            </View>
            <View style={[styles.countdownPill, colorStyles.countdownPill]}>
              <Text style={[styles.countdownText, colorStyles.countdownText]}>
                {`متبقي ${nextPrayer.remainingText}`}
              </Text>
            </View>
          </View>

          <View style={styles.prayerBottomRow}>
            <Text style={[styles.prayerTimeText, colorStyles.prayerTimeText]}>
              {`${nextPrayer.name} — ${nextPrayer.formattedTime}`}
            </Text>
            <Text style={[styles.cityText, colorStyles.cityText]}>
              {locationCity.split('،')[0]}
            </Text>
          </View>
        </View>

        {/* Central Circular Istigfar Counter */}
        <View style={styles.istigfarSection}>
          <Animated.View
            style={[styles.istigfarAnimatedWrap, istigfarAnimatedStyle]}
          >
            <Pressable
              onPress={handleTapIstigfar}
              style={[
                styles.istigfarCircleButton,
                colorStyles.istigfarCircleButton,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`استغفر الله، العداد الحالي ${istigfar}`}
            >
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.istigfarGlowRing,
                  colorStyles.istigfarGlowRing,
                  istigfarGlowAnimatedStyle,
                ]}
              />
              <View
                pointerEvents="none"
                style={[styles.istigfarInnerRing, colorStyles.istigfarInnerRing]}
              />
              <HandsPraying size={28} weight="fill" color={colors.primary} />
              <Text style={[styles.istigfarLabel, colorStyles.istigfarLabel]}>
                استغفر الله
              </Text>
              <AnimatedCounterText
                key={istigfar}
                value={istigfar}
                style={[styles.istigfarCount, colorStyles.istigfarCount]}
              />
            </Pressable>
          </Animated.View>
        </View>

        {/* Compact Daily Salawat Counter Card */}
        <TouchableOpacity
          onPress={handleTapSalawat}
          activeOpacity={0.85}
          style={[styles.salawatCard, colorStyles.salawatCard]}
          accessibilityRole="button"
          accessibilityLabel={`الصلاة على النبي ﷺ، العداد الحالي ${salawat}`}
        >
          <View style={styles.salawatLabelGroup}>
            <View style={[styles.salawatIconBadge, colorStyles.salawatIconBadge]}>
              <Sparkle size={18} weight="duotone" color={colors.gold} />
            </View>
            <View style={styles.salawatTextGroup}>
              <Text style={[styles.salawatTitle, colorStyles.salawatTitle]}>
                اللهم صلِّ على نبينا محمد ﷺ
              </Text>
              <Text style={[styles.salawatSubtitle, colorStyles.salawatSubtitle]}>
                اضغط للتسبيح اليومي
              </Text>
            </View>
          </View>
          <View style={[styles.salawatCountPill, colorStyles.salawatCountPill]}>
            <Text style={[styles.salawatCountText, colorStyles.salawatCountText]}>
              {salawat}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Quick Azkar Categories Horizontal Row */}
        <View style={styles.quickSection}>
          <View style={styles.quickSectionHeader}>
            <Text style={[styles.sectionTitle, colorStyles.sectionTitle]}>
              أذكار اليوم
            </Text>
            <TouchableOpacity
              onPress={handleViewAllAzkar}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <Text style={[styles.viewAllLink, colorStyles.viewAllLink]}>
                عرض الكل
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickScrollContent}
          >
            {QUICK_AZKAR_ITEMS.map((item) => {
              const QuickIcon = item.icon;
              const iconCircleStyle =
                item.variant === 'accent'
                  ? colorStyles.quickIconAccent
                  : item.variant === 'muted'
                    ? colorStyles.quickIconMuted
                    : colorStyles.quickIconPrimary;
              const iconColor =
                item.variant === 'accent'
                  ? colors.gold
                  : item.variant === 'muted'
                    ? colors.textMuted
                    : colors.primary;

              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => handleOpenQuickCategory(item.category_id)}
                  activeOpacity={0.8}
                  style={[styles.quickCard, colorStyles.quickCard]}
                  accessibilityRole="button"
                >
                  <View style={[styles.quickIconCircle, iconCircleStyle]}>
                    <QuickIcon size={28} weight="duotone" color={iconColor} />
                  </View>
                  <Text
                    style={[styles.quickCardLabel, colorStyles.quickCardLabel]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </ScrollView>
    </View>
  );
}

export default HomeScreen;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const primaryContainer = isDark ? '#172E23' : PALETTE_PRIMARY_CONTAINER;
  const accentContainer = isDark ? '#2B2313' : PALETTE_ACCENT_CONTAINER;
  const onAccentContainer = isDark ? colors.gold : PALETTE_ON_ACCENT_CONTAINER;
  const surfaceMuted = isDark ? '#1A2B23' : PALETTE_SURFACE_MUTED;
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;

  return StyleSheet.create({
    container: {
      backgroundColor: colors.background,
    },
    prayerCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    prayerLabelText: {
      color: colors.textMuted,
    },
    countdownPill: {
      backgroundColor: accentContainer,
    },
    countdownText: {
      color: onAccentContainer,
    },
    prayerTimeText: {
      color: accentPrimary,
    },
    cityText: {
      color: colors.textMuted,
    },
    istigfarCircleButton: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    istigfarInnerRing: {
      borderColor: accentContainer,
    },
    istigfarGlowRing: {
      borderColor: colors.gold,
    },
    istigfarLabel: {
      color: colors.textMuted,
    },
    istigfarCount: {
      color: accentPrimary,
    },
    salawatCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    salawatIconBadge: {
      backgroundColor: accentContainer,
    },
    salawatTitle: {
      color: colors.text,
    },
    salawatSubtitle: {
      color: colors.textMuted,
    },
    salawatCountPill: {
      backgroundColor: primaryContainer,
    },
    salawatCountText: {
      color: accentPrimary,
    },
    sectionTitle: {
      color: colors.text,
    },
    viewAllLink: {
      color: accentPrimary,
    },
    quickCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    quickIconAccent: {
      backgroundColor: accentContainer,
    },
    quickIconPrimary: {
      backgroundColor: primaryContainer,
    },
    quickIconMuted: {
      backgroundColor: surfaceMuted,
    },
    quickCardLabel: {
      color: colors.text,
    },
  });
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 18,
  },
  prayerCard: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    gap: 12,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  prayerTopRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  prayerLabelGroup: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  prayerLabelText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 14,
    writingDirection: 'rtl',
  },
  countdownPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countdownText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
  prayerBottomRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  prayerTimeText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 22,
    lineHeight: 32,
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
  cityText: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 15,
    writingDirection: 'rtl',
  },
  istigfarSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  istigfarAnimatedWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  istigfarCircleButton: {
    width: 268,
    height: 268,
    borderRadius: 134,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 5,
  },
  istigfarInnerRing: {
    position: 'absolute',
    top: 16,
    bottom: 16,
    left: 16,
    right: 16,
    borderRadius: 118,
    borderWidth: 2,
  },
  istigfarGlowRing: {
    position: 'absolute',
    top: -1,
    bottom: -1,
    left: -1,
    right: -1,
    borderRadius: 134,
    borderWidth: 2.5,
  },
  istigfarLabel: {
    ...typography.headlineMd,
    writingDirection: 'rtl',
  },
  istigfarCount: {
    ...typography.displayXlMobile,
  },
  salawatCard: {
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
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
  salawatLabelGroup: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  salawatIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  salawatTextGroup: {
    flex: 1,
    gap: 2,
  },
  salawatTitle: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 15,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  salawatSubtitle: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 12,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  salawatCountPill: {
    minWidth: 48,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  salawatCountText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  quickSection: {
    marginTop: 'auto',
    gap: 12,
  },
  quickSectionHeader: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 18,
    writingDirection: 'rtl',
  },
  viewAllLink: {
    ...typography.labelMd,
    writingDirection: 'rtl',
  },
  quickScrollContent: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 2,
  },
  quickCard: {
    minWidth: 112,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    alignItems: 'center',
    gap: 8,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  quickIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickCardLabel: {
    ...typography.labelMd,
    writingDirection: 'rtl',
  },
});
