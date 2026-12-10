import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import {
  ArrowsClockwise,
  Bed,
  Check,
  Clock,
  Copy,
  GearSix,
  HandsPraying,
  MoonStars,
  SunHorizon,
  type Icon as PhosphorIcon,
} from 'phosphor-react-native';
import Header from '../components/Header';
import IconButton from '../components/IconButton';
import {
  IslamicCornerOrnaments,
  IslamicOrnamentalDivider,
  IslamicRosetteWatermark,
  KhatamStarIcon,
} from '../components/IslamicCardArt';
import { db } from '../db/database';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import { useSettings } from '../store/useSettings';
import type { RootTabParamList } from '../navigation/types';
import { toArabicDigits } from '../utils/arabicDigits';
import {
  formatArabicHijriDate,
  getNextPrayerInfo,
} from '../utils/prayerTimes';

interface GeneralZikrItem {
  azkar_id: number;
  content: string;
  name: string | null;
  category_name: string;
  target_count: number | null;
}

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
const PALETTE_ON_SURFACE_SECONDARY = '#484741';

export function HomeScreen() {
  const { colors, mode } = useTheme();
  const colorStyles = useMemo(
    () => makeColorStyles(colors, mode === 'dark'),
    [colors, mode]
  );

  const navigation =
    useNavigation<BottomTabNavigationProp<RootTabParamList>>();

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
  const [generalAzkar, setGeneralAzkar] = useState<GeneralZikrItem[]>([]);
  const [currentZikr, setCurrentZikr] = useState<GeneralZikrItem | null>(null);
  const [currentZikrCount, setCurrentZikrCount] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const copyResetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const tasbihScale = useSharedValue(1);

  const tasbihAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: tasbihScale.value }],
  }));

  const loadGeneralAzkar = useCallback(() => {
    try {
      const rows = db.getAllSync<GeneralZikrItem>(
        `SELECT a.azkar_id, d.content, a.name, c.name AS category_name, atc.count AS target_count
         FROM azkar a
         JOIN azkar_description d ON a.azkar_id = d.azkar_id
         JOIN azkar_to_category atc ON a.azkar_id = atc.azkar_id
         JOIN category c ON atc.category_id = c.category_id
         WHERE c.is_daily = 0 AND d.language = 0
         ORDER BY RANDOM()`
      );
      setGeneralAzkar(rows);
      setCurrentZikr((prev) => {
        if (rows.length === 0) {
          return null;
        }
        if (prev) {
          const matching = rows.find((item) => item.azkar_id === prev.azkar_id);
          if (matching) {
            return matching;
          }
        }
        const randomIndex = Math.floor(Math.random() * rows.length);
        return rows[randomIndex];
      });
    } catch {
      setGeneralAzkar([]);
      setCurrentZikr(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadGeneralAzkar();
    }, [loadGeneralAzkar])
  );

  useEffect(() => {
    return () => {
      if (copyResetTimeoutRef.current) {
        clearTimeout(copyResetTimeoutRef.current);
      }
    };
  }, []);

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

  const handleNextZikr = useCallback(() => {
    if (generalAzkar.length === 0) {
      return;
    }
    if (hapticsEnabled) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setCurrentZikr((prev) => {
      if (generalAzkar.length === 1) {
        return generalAzkar[0];
      }
      const candidates = prev
        ? generalAzkar.filter((item) => item.azkar_id !== prev.azkar_id)
        : generalAzkar;
      const pool = candidates.length > 0 ? candidates : generalAzkar;
      const randomIndex = Math.floor(Math.random() * pool.length);
      return pool[randomIndex];
    });
    setCurrentZikrCount(0);
    setCopied(false);
  }, [generalAzkar, hapticsEnabled]);

  const handleTapTasbih = useCallback(() => {
    if (!currentZikr) {
      return;
    }
    const target = currentZikr.target_count;
    const nextCount =
      target !== null && target > 0
        ? currentZikrCount < target
          ? currentZikrCount + 1
          : 0
        : currentZikrCount + 1;

    if (hapticsEnabled) {
      if (
        (target !== null && target > 0 && nextCount === target) ||
        ((target === null || target <= 0) &&
          nextCount > 0 &&
          nextCount % 33 === 0)
      ) {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        );
      } else {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    }
    tasbihScale.value = withSequence(
      withTiming(0.98, { duration: 100 }),
      withTiming(1, { duration: 100 })
    );
    setCurrentZikrCount(nextCount);
  }, [currentZikr, currentZikrCount, hapticsEnabled, tasbihScale]);

  const handleCopyZikr = useCallback(() => {
    if (!currentZikr) {
      return;
    }
    if (hapticsEnabled) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    void Clipboard.setStringAsync(currentZikr.content).catch(() => {});
    setCopied(true);
    if (copyResetTimeoutRef.current) {
      clearTimeout(copyResetTimeoutRef.current);
    }
    copyResetTimeoutRef.current = setTimeout(() => {
      setCopied(false);
    }, 1200);
  }, [currentZikr, hapticsEnabled]);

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

        {/* Random Zikr Card — Islamic Art Illuminated Frame */}
        <View style={styles.randomZikrSection}>
          <View style={[styles.randomZikrCard, colorStyles.randomZikrCard]}>
            <View style={styles.randomZikrHeaderRow}>
              <View style={[styles.featuredBadge, colorStyles.featuredBadge]}>
                <KhatamStarIcon
                  size={14}
                  color={mode === 'dark' ? colors.primaryLight : colors.primary}
                />
                <Text
                  style={[
                    styles.featuredBadgeText,
                    colorStyles.featuredBadgeText,
                  ]}
                >
                  ذكر مختار
                </Text>
              </View>

              <TouchableOpacity
                onPress={handleNextZikr}
                disabled={generalAzkar.length <= 1}
                activeOpacity={0.75}
                style={[
                  styles.anotherZikrButton,
                  colorStyles.anotherZikrButton,
                  generalAzkar.length <= 1 && styles.anotherZikrButtonDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel="ذكر آخر"
              >
                <ArrowsClockwise
                  size={15}
                  weight="regular"
                  color={
                    mode === 'dark'
                      ? colors.textMuted
                      : PALETTE_ON_SURFACE_SECONDARY
                  }
                />
                <Text
                  style={[
                    styles.anotherZikrText,
                    colorStyles.anotherZikrText,
                  ]}
                >
                  ذكر آخر
                </Text>
              </TouchableOpacity>
            </View>

            {/* Illuminated Sanctuary Panel */}
            <View style={[styles.sanctuaryFrame, colorStyles.sanctuaryFrame]}>
              <IslamicRosetteWatermark
                size={184}
                primaryColor={
                  mode === 'dark' ? colors.primaryLight : colors.primary
                }
                goldColor={colors.gold}
                opacity={mode === 'dark' ? 0.11 : 0.08}
              />
              <IslamicCornerOrnaments
                color={colors.gold}
                opacity={mode === 'dark' ? 0.42 : 0.55}
              />

              {currentZikr ? (
                <Animated.View
                  key={currentZikr.azkar_id}
                  entering={FadeIn.duration(220)}
                  style={styles.sanctuaryContent}
                >
                  <IslamicOrnamentalDivider
                    goldColor={colors.gold}
                    accentColor={
                      mode === 'dark' ? colors.primaryLight : colors.primary
                    }
                  />

                  <Text
                    style={[styles.randomZikrText, colorStyles.randomZikrText]}
                  >
                    {currentZikr.content}
                  </Text>

                  <View style={styles.sanctuaryMetaGroup}>
                    {currentZikr.name ? (
                      <Text
                        style={[
                          styles.randomZikrSource,
                          colorStyles.randomZikrSource,
                        ]}
                      >
                        {currentZikr.name}
                      </Text>
                    ) : null}

                    <View
                      style={[
                        styles.categoryOriginPill,
                        colorStyles.categoryOriginPill,
                      ]}
                    >
                      <Text
                        style={[
                          styles.categoryOriginText,
                          colorStyles.categoryOriginText,
                        ]}
                      >
                        {currentZikr.category_name}
                      </Text>
                    </View>
                  </View>

                  <IslamicOrnamentalDivider
                    goldColor={colors.gold}
                    accentColor={
                      mode === 'dark' ? colors.primaryLight : colors.primary
                    }
                  />
                </Animated.View>
              ) : (
                <View style={styles.emptySanctuary}>
                  <Text
                    style={[
                      styles.emptySanctuaryText,
                      colorStyles.randomZikrSource,
                    ]}
                  >
                    لا توجد أذكار في الأقسام العامة بعد
                  </Text>
                  <TouchableOpacity
                    onPress={handleViewAllAzkar}
                    activeOpacity={0.8}
                    style={[
                      styles.emptySanctuaryButton,
                      colorStyles.featuredBadge,
                    ]}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        styles.featuredBadgeText,
                        colorStyles.featuredBadgeText,
                      ]}
                    >
                      استعراض الأذكار
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {currentZikr ? (
              <View style={styles.randomZikrActionsRow}>
                <Animated.View
                  style={[styles.tasbihButtonWrap, tasbihAnimatedStyle]}
                >
                  <Pressable
                    onPress={handleTapTasbih}
                    style={({ pressed }) => [
                      styles.tasbihButton,
                      colorStyles.tasbihButton,
                      pressed && colorStyles.tasbihButtonPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={
                      currentZikr.target_count !== null &&
                      currentZikr.target_count > 0
                        ? `سبّح الآن، ${currentZikrCount} من ${currentZikr.target_count}`
                        : `سبّح الآن، ${currentZikrCount}`
                    }
                  >
                    <Text style={styles.tasbihButtonLabel}>سبّح الآن</Text>
                    <View
                      style={[
                        styles.tasbihCountPill,
                        currentZikr.target_count !== null &&
                          currentZikr.target_count > 0 &&
                          currentZikrCount === currentZikr.target_count &&
                          colorStyles.tasbihCountPillCompleted,
                      ]}
                    >
                      <Text
                        style={[
                          styles.tasbihCountText,
                          currentZikr.target_count !== null &&
                            currentZikr.target_count > 0 &&
                            currentZikrCount === currentZikr.target_count &&
                            colorStyles.tasbihCountTextCompleted,
                        ]}
                      >
                        {currentZikr.target_count !== null &&
                        currentZikr.target_count > 0
                          ? `${toArabicDigits(currentZikrCount)} / ${toArabicDigits(currentZikr.target_count)}`
                          : toArabicDigits(currentZikrCount)}
                      </Text>
                    </View>
                  </Pressable>
                </Animated.View>

                <TouchableOpacity
                  onPress={handleCopyZikr}
                  activeOpacity={0.8}
                  style={[
                    styles.copyButton,
                    colorStyles.copyButton,
                    copied && colorStyles.copyButtonActive,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="نسخ الذكر"
                >
                  {copied ? (
                    <Check
                      size={18}
                      weight="bold"
                      color={
                        mode === 'dark' ? colors.primaryLight : colors.primary
                      }
                    />
                  ) : (
                    <Copy
                      size={18}
                      weight="regular"
                      color={
                        mode === 'dark'
                          ? colors.textMuted
                          : PALETTE_ON_SURFACE_SECONDARY
                      }
                    />
                  )}
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </View>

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
  const onSurfaceSecondary = isDark
    ? colors.textMuted
    : PALETTE_ON_SURFACE_SECONDARY;
  const primaryPress = isDark ? '#145C38' : '#093822';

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
    randomZikrCard: {
      backgroundColor: colors.card,
      borderColor: isDark ? '#273A30' : '#DFD5BF',
      shadowColor: colors.primary,
    },
    sanctuaryFrame: {
      backgroundColor: isDark ? '#15251E' : '#FCF9F2',
      borderColor: isDark
        ? 'rgba(212, 175, 55, 0.24)'
        : 'rgba(201, 162, 39, 0.28)',
    },
    featuredBadge: {
      backgroundColor: primaryContainer,
    },
    featuredBadgeText: {
      color: accentPrimary,
    },
    anotherZikrButton: {
      backgroundColor: surfaceMuted,
    },
    anotherZikrText: {
      color: onSurfaceSecondary,
    },
    randomZikrText: {
      color: colors.text,
    },
    randomZikrSource: {
      color: colors.textMuted,
    },
    categoryOriginPill: {
      backgroundColor: accentContainer,
    },
    categoryOriginText: {
      color: onAccentContainer,
    },
    tasbihButton: {
      backgroundColor: colors.primary,
    },
    tasbihButtonPressed: {
      backgroundColor: primaryPress,
    },
    tasbihCountPillCompleted: {
      backgroundColor: accentContainer,
    },
    tasbihCountTextCompleted: {
      color: onAccentContainer,
    },
    copyButton: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    copyButtonActive: {
      backgroundColor: primaryContainer,
      borderColor: accentPrimary,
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
  randomZikrSection: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 6,
  },
  randomZikrCard: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    gap: 14,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 18,
    elevation: 3,
  },
  randomZikrHeaderRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  featuredBadge: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  featuredBadgeText: {
    ...typography.labelSm,
    fontFamily: fontFamilies.cairoSemiBold,
    writingDirection: 'rtl',
  },
  anotherZikrButton: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  anotherZikrButtonDisabled: {
    opacity: 0.5,
  },
  anotherZikrText: {
    ...typography.labelSm,
    fontFamily: fontFamilies.cairoSemiBold,
    writingDirection: 'rtl',
  },
  sanctuaryFrame: {
    position: 'relative',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 20,
    paddingHorizontal: 18,
    overflow: 'hidden',
    minHeight: 168,
    justifyContent: 'center',
  },
  sanctuaryContent: {
    alignItems: 'center',
    gap: 12,
  },
  randomZikrText: {
    ...typography.bodyAzkar,
    lineHeight: 35,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  sanctuaryMetaGroup: {
    alignItems: 'center',
    gap: 6,
  },
  randomZikrSource: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  categoryOriginPill: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
  },
  categoryOriginText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 11,
    lineHeight: 16,
    writingDirection: 'rtl',
  },
  emptySanctuary: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  emptySanctuaryText: {
    fontFamily: fontFamilies.tajawalMedium,
    fontSize: 15,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  emptySanctuaryButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  randomZikrActionsRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tasbihButtonWrap: {
    flex: 1,
  },
  tasbihButton: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 999,
  },
  tasbihButtonLabel: {
    ...typography.labelMd,
    color: '#FFFFFF',
    writingDirection: 'rtl',
  },
  tasbihCountPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  tasbihCountText: {
    ...typography.labelSm,
    fontFamily: fontFamilies.cairoSemiBold,
    fontVariant: ['tabular-nums'],
    color: '#FFFFFF',
  },
  copyButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
