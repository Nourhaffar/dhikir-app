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
import { useFocusEffect } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import {
  ArrowCounterClockwise,
  ChartBar,
  Vibrate,
} from 'phosphor-react-native';
import AnimatedCounterText from '../components/AnimatedCounterText';
import Header from '../components/Header';
import IconButton from '../components/IconButton';
import { db } from '../db/database';
import { useSettings } from '../store/useSettings';
import { useStore } from '../store/useStore';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';

type CounterMode = 'istigfar' | 'salawat';

interface DailyAnalyseRow {
  date: string;
  value: string | null;
}

interface WeeklyDayBar {
  dateKey: string;
  dayLabel: string;
  count: number;
  isToday: boolean;
}

const ARABIC_SHORT_WEEKDAYS = [
  'أحد',
  'إثنين',
  'ثلاثاء',
  'أربعاء',
  'خميس',
  'جمعة',
  'سبت',
];

// Stitch design system surface tints complementing src/theme/colors.ts
const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_ACCENT_CONTAINER = '#FFEFCE';
const PALETTE_RING_GOLD = 'rgba(201, 162, 39, 0.4)';
const PALETTE_BORDER_PRIMARY_SOFT = 'rgba(15, 81, 50, 0.2)';

function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function IstigfarScreen() {
  const { colors, mode } = useTheme();
  const colorStyles = useMemo(
    () => makeColorStyles(colors, mode === 'dark'),
    [colors, mode]
  );

  const istigfar = useStore((state) => state.istigfar);
  const salawat = useStore((state) => state.salawat);
  const incrementIstigfar = useStore((state) => state.increment);
  const incrementSalawat = useStore((state) => state.incrementSalawat);

  const vibrationEnabled = useSettings((state) => state.haptics === 'true');
  const setSetting = useSettings((state) => state.setSetting);

  const [counterMode, setCounterMode] = useState<CounterMode>('istigfar');
  const [sessionCounts, setSessionCounts] = useState<Record<CounterMode, number>>({
    istigfar: 0,
    salawat: 0,
  });
  const [historyMap, setHistoryMap] = useState<Record<string, number>>({});

  const circleScale = useSharedValue(1);
  const glowOpacity = useSharedValue(0);

  const circleAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: circleScale.value }],
  }));

  const glowAnimatedStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  const loadWeeklyHistory = useCallback(() => {
    const today = new Date();
    const startDate = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 6
    );
    const startKey = formatLocalDateKey(startDate);
    const endKey = formatLocalDateKey(today);

    const rows = db.getAllSync<DailyAnalyseRow>(
      'SELECT date, value FROM app_analyse WHERE key = ? AND date >= ? AND date <= ?',
      [counterMode, startKey, endKey]
    );

    const mapped: Record<string, number> = {};
    for (const row of rows) {
      const parsed = Number(row.value ?? 0);
      mapped[row.date] = Number.isFinite(parsed) ? parsed : 0;
    }
    setHistoryMap(mapped);
  }, [counterMode]);

  // Reload weekly DB rows whenever screen comes into focus or mode changes
  useFocusEffect(
    useCallback(() => {
      loadWeeklyHistory();
    }, [loadWeeklyHistory])
  );

  useEffect(() => {
    loadWeeklyHistory();
  }, [loadWeeklyHistory]);

  const activeDailyCount = counterMode === 'istigfar' ? istigfar : salawat;
  const activeSessionCount = sessionCounts[counterMode];

  const weeklyBars: WeeklyDayBar[] = useMemo(() => {
    const today = new Date();
    const todayKey = formatLocalDateKey(today);
    const bars: WeeklyDayBar[] = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
      const target = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - offset
      );
      const dateKey = formatLocalDateKey(target);
      const isToday = dateKey === todayKey;
      const count = isToday ? activeDailyCount : (historyMap[dateKey] ?? 0);

      bars.push({
        dateKey,
        dayLabel: ARABIC_SHORT_WEEKDAYS[target.getDay()],
        count,
        isToday,
      });
    }

    return bars;
  }, [activeDailyCount, historyMap]);

  const weeklyTotal = useMemo(
    () => weeklyBars.reduce((sum, bar) => sum + bar.count, 0),
    [weeklyBars]
  );

  const maxWeeklyCount = useMemo(() => {
    let maxVal = 1;
    for (const bar of weeklyBars) {
      if (bar.count > maxVal) {
        maxVal = bar.count;
      }
    }
    return maxVal;
  }, [weeklyBars]);

  const handleToggleHaptic = useCallback(() => {
    setSetting('haptics', vibrationEnabled ? 'false' : 'true');
  }, [setSetting, vibrationEnabled]);

  const handleSelectMode = useCallback(
    (nextMode: CounterMode) => {
      if (vibrationEnabled) {
        void Haptics.selectionAsync();
      }
      setCounterMode(nextMode);
    },
    [vibrationEnabled]
  );

  const handleIncrement = useCallback(() => {
    if (vibrationEnabled) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    circleScale.value = withSequence(
      withTiming(0.94, { duration: 120 }),
      withTiming(1, { duration: 120 })
    );
    glowOpacity.value = 0.6;
    glowOpacity.value = withTiming(0, { duration: 400 });

    setSessionCounts((prev) => ({
      ...prev,
      [counterMode]: prev[counterMode] + 1,
    }));
    if (counterMode === 'istigfar') {
      incrementIstigfar();
    } else {
      incrementSalawat();
    }
  }, [
    circleScale,
    counterMode,
    glowOpacity,
    incrementIstigfar,
    incrementSalawat,
    vibrationEnabled,
  ]);

  const handleResetSession = useCallback(() => {
    if (vibrationEnabled) {
      void Haptics.selectionAsync();
    }
    setSessionCounts((prev) => ({
      ...prev,
      [counterMode]: 0,
    }));
  }, [counterMode, vibrationEnabled]);

  const headerTitle = counterMode === 'istigfar' ? 'الاستغفار' : 'الصلاة على النبي';
  const headerSubtitle =
    counterMode === 'istigfar'
      ? 'استغفر الله العظيم وأتوب إليه'
      : 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ ﷺ';
  const circlePrompt =
    counterMode === 'istigfar' ? 'استغفر الله' : 'اللهم صلِّ على محمد';

  return (
    <View style={[styles.container, colorStyles.container]}>
      <Header
        title={headerTitle}
        subtitle={headerSubtitle}
        leftAction={
          <IconButton
            onPress={handleToggleHaptic}
            accessibilityLabel="تفعيل أو إيقاف الاهتزاز"
          >
            <Vibrate
              size={20}
              weight={vibrationEnabled ? 'fill' : 'regular'}
              color={vibrationEnabled ? colors.primary : colors.textMuted}
            />
          </IconButton>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Mode Switcher: Istigfar / Salawat */}
        <View style={[styles.modeSwitcher, colorStyles.modeSwitcher]}>
          <TouchableOpacity
            onPress={() => handleSelectMode('istigfar')}
            activeOpacity={0.8}
            style={[
              styles.modePill,
              counterMode === 'istigfar' && colorStyles.modePillActive,
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: counterMode === 'istigfar' }}
          >
            <Text
              style={[
                styles.modePillText,
                colorStyles.modePillText,
                counterMode === 'istigfar' && colorStyles.modePillTextActive,
              ]}
            >
              الاستغفار
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleSelectMode('salawat')}
            activeOpacity={0.8}
            style={[
              styles.modePill,
              counterMode === 'salawat' && colorStyles.modePillActive,
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: counterMode === 'salawat' }}
          >
            <Text
              style={[
                styles.modePillText,
                colorStyles.modePillText,
                counterMode === 'salawat' && colorStyles.modePillTextActive,
              ]}
            >
              الصلاة على النبي ﷺ
            </Text>
          </TouchableOpacity>
        </View>

        {/* Large Circular Tap-to-Increment Counter + Reset */}
        <View style={styles.counterSection}>
          <Animated.View style={circleAnimatedStyle}>
            <Pressable
              onPress={handleIncrement}
              style={[styles.circleButton, colorStyles.circleButton]}
              accessibilityRole="button"
              accessibilityLabel={`${circlePrompt}، العداد الحالي ${activeSessionCount}`}
            >
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.circleGlowRing,
                  colorStyles.circleGlowRing,
                  glowAnimatedStyle,
                ]}
              />
              <View
                pointerEvents="none"
                style={[styles.circleInnerRing, colorStyles.circleInnerRing]}
              />
              <Text style={[styles.circleTitle, colorStyles.circleTitle]}>
                {circlePrompt}
              </Text>
              <AnimatedCounterText
                key={`${counterMode}-${activeSessionCount}`}
                value={activeSessionCount}
                style={[styles.circleCount, colorStyles.circleCount]}
              />
              <Text style={[styles.circleHint, colorStyles.circleHint]}>
                اضغط للتسبيح
              </Text>
            </Pressable>
          </Animated.View>

          <TouchableOpacity
            onPress={handleResetSession}
            activeOpacity={0.8}
            style={[styles.resetButton, colorStyles.resetButton]}
            accessibilityRole="button"
            accessibilityLabel="إعادة تعيين عداد الجلسة"
          >
            <ArrowCounterClockwise
              size={18}
              weight="bold"
              color={colors.textMuted}
            />
            <Text style={[styles.resetText, colorStyles.resetText]}>
              إعادة تعيين
            </Text>
          </TouchableOpacity>
        </View>

        {/* Daily Stats & Weekly Bar Chart */}
        <View style={styles.statsSection}>
          <View style={[styles.dailyStatCard, colorStyles.dailyStatCard]}>
            <View style={styles.dailyStatTextGroup}>
              <Text
                style={[styles.dailyStatLabel, colorStyles.dailyStatLabel]}
              >
                إحصائية اليوم
              </Text>
              <Text
                style={[styles.dailyStatValue, colorStyles.dailyStatValue]}
              >{`${activeDailyCount} تسبيحة`}</Text>
            </View>
            <View style={[styles.dailyStatBadge, colorStyles.dailyStatBadge]}>
              <ChartBar size={22} weight="duotone" color={colors.primary} />
            </View>
          </View>

          <View style={[styles.weeklyCard, colorStyles.weeklyCard]}>
            <View style={styles.weeklyHeader}>
              <View style={styles.weeklyTitleRow}>
                <ChartBar size={20} weight="duotone" color={colors.primary} />
                <Text style={[styles.weeklyTitle, colorStyles.weeklyTitle]}>
                  الإحصائية الأسبوعية
                </Text>
              </View>
              <Text
                style={[styles.weeklyTotal, colorStyles.weeklyTotal]}
              >{`المجموع: ${weeklyTotal}`}</Text>
            </View>

            <View style={styles.chartRow}>
              {weeklyBars.map((bar) => {
                const barHeight =
                  bar.count === 0
                    ? 8
                    : Math.max(12, Math.round((bar.count / maxWeeklyCount) * 86));

                return (
                  <View key={bar.dateKey} style={styles.barColumn}>
                    <View
                      style={[
                        styles.barFill,
                        bar.isToday
                          ? colorStyles.barFillToday
                          : colorStyles.barFillPast,
                        { height: barHeight },
                      ]}
                    />
                    <Text
                      style={[
                        styles.barDayLabel,
                        colorStyles.barDayLabel,
                        bar.isToday && styles.barDayLabelToday,
                        bar.isToday && colorStyles.barDayLabelToday,
                      ]}
                    >
                      {bar.dayLabel}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

export default IstigfarScreen;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const primaryContainer = isDark ? '#172C22' : PALETTE_PRIMARY_CONTAINER;
  const accentContainer = isDark ? '#2B2313' : PALETTE_ACCENT_CONTAINER;
  const ringGold = isDark ? 'rgba(212, 175, 55, 0.35)' : PALETTE_RING_GOLD;
  const borderPrimarySoft = isDark
    ? 'rgba(27, 122, 75, 0.45)'
    : PALETTE_BORDER_PRIMARY_SOFT;
  const accentPrimaryText = isDark ? colors.primaryLight : colors.primary;

  return StyleSheet.create({
    container: {
      backgroundColor: colors.background,
    },
    modeSwitcher: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    modePillActive: {
      backgroundColor: colors.primary,
    },
    modePillText: {
      color: colors.textMuted,
    },
    modePillTextActive: {
      color: '#FFFFFF',
    },
    circleButton: {
      backgroundColor: colors.card,
      borderColor: borderPrimarySoft,
      shadowColor: colors.primary,
    },
    circleInnerRing: {
      borderColor: ringGold,
    },
    circleGlowRing: {
      borderColor: colors.gold,
    },
    circleTitle: {
      color: accentPrimaryText,
    },
    circleCount: {
      color: colors.text,
    },
    circleHint: {
      color: colors.textMuted,
    },
    resetButton: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    resetText: {
      color: colors.text,
    },
    dailyStatCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    dailyStatLabel: {
      color: colors.textMuted,
    },
    dailyStatValue: {
      color: accentPrimaryText,
    },
    dailyStatBadge: {
      backgroundColor: accentContainer,
    },
    weeklyCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    weeklyTitle: {
      color: colors.text,
    },
    weeklyTotal: {
      color: colors.textMuted,
    },
    barFillPast: {
      backgroundColor: primaryContainer,
    },
    barFillToday: {
      backgroundColor: colors.primary,
    },
    barDayLabel: {
      color: colors.textMuted,
    },
    barDayLabelToday: {
      color: accentPrimaryText,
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
  modeSwitcher: {
    direction: 'rtl',
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    gap: 6,
  },
  modePill: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modePillText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 13,
    writingDirection: 'rtl',
  },
  counterSection: {
    alignItems: 'center',
    gap: 16,
    paddingVertical: 6,
  },
  circleButton: {
    width: 208,
    height: 208,
    borderRadius: 104,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 14,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.09,
    shadowRadius: 18,
    elevation: 5,
  },
  circleInnerRing: {
    position: 'absolute',
    top: 12,
    bottom: 12,
    left: 12,
    right: 12,
    borderRadius: 92,
    borderWidth: 2,
  },
  circleGlowRing: {
    position: 'absolute',
    top: -2,
    bottom: -2,
    left: -2,
    right: -2,
    borderRadius: 104,
    borderWidth: 3,
  },
  circleTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  circleCount: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 38,
    lineHeight: 46,
    fontVariant: ['tabular-nums'],
  },
  circleHint: {
    fontFamily: fontFamilies.cairoMedium,
    fontSize: 12,
    writingDirection: 'rtl',
  },
  resetButton: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 9,
  },
  resetText: {
    ...typography.labelMd,
    writingDirection: 'rtl',
  },
  statsSection: {
    gap: 12,
  },
  dailyStatCard: {
    borderRadius: 16,
    padding: 16,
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
  dailyStatTextGroup: {
    gap: 4,
  },
  dailyStatLabel: {
    ...typography.labelMd,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  dailyStatValue: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 22,
    lineHeight: 30,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
  dailyStatBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weeklyCard: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    gap: 16,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  weeklyHeader: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weeklyTitleRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  weeklyTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 17,
    writingDirection: 'rtl',
  },
  weeklyTotal: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
  chartRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 112,
    paddingTop: 8,
  },
  barColumn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  barFill: {
    width: 16,
    borderRadius: 6,
  },
  barDayLabel: {
    fontFamily: fontFamilies.cairoMedium,
    fontSize: 11,
    writingDirection: 'rtl',
  },
  barDayLabelToday: {
    fontFamily: fontFamilies.cairoBold,
  },
});
