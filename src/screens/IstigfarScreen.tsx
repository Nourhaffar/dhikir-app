import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  type ListRenderItem,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { CalendarBlank, Fire, Plus, Sparkle } from 'phosphor-react-native';
import Header from '../components/Header';
import QuickTasbihModal from '../components/QuickTasbihModal';
import {
  AzkarProgressService,
  type QuickTasbihOption,
  type StrictLogSession,
  type StrictLogSummary,
} from '../services/AzkarProgressService';
import { useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

type LogFilter = 'all' | 'today' | 'week' | 'done';

interface FilterOption {
  key: LogFilter;
  label: string;
}

const FILTER_OPTIONS: readonly FilterOption[] = [
  { key: 'all', label: 'الكل' },
  { key: 'today', label: 'اليوم' },
  { key: 'week', label: 'هذا الأسبوع' },
  { key: 'done', label: 'مكتمل' },
];

// Stitch design system surface tints complementing src/theme/colors.ts
const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_ACCENT_CONTAINER = '#FFEFCE';
const PALETTE_ON_ACCENT_CONTAINER = '#3D2E00';
const PALETTE_SURFACE_MUTED = '#F4F0E8';
const PALETTE_ON_SURFACE_SECONDARY = '#484741';

const EMPTY_SUMMARY: StrictLogSummary = {
  todayTotal: 0,
  todaySessionsCount: 0,
  weekTotal: 0,
  streakDays: 0,
  sessions: [],
};

function formatSessionsCountLabel(count: number): string {
  const ar = toArabicDigits(count);
  if (count === 0) return 'لا توجد جلسات مسجلة';
  if (count === 1) return 'جلسة واحدة مسجلة';
  if (count === 2) return 'جلستان مسجلتان';
  if (count <= 10) return `${ar} جلسات مسجلة`;
  return `${ar} جلسة مسجلة`;
}

function formatStreakLabel(days: number): string {
  const ar = toArabicDigits(days);
  if (days === 0) return 'ابدأ التتابع اليوم';
  if (days === 1) return 'يوم واحد متواصل';
  if (days === 2) return 'يومان متواصلان';
  if (days <= 10) return `${ar} أيام متواصلة`;
  return `${ar} يوماً متواصلاً`;
}

export function IstigfarScreen() {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );

  const hapticsEnabled = useSettings((state) => state.haptics === 'true');

  const [summary, setSummary] = useState<StrictLogSummary>(EMPTY_SUMMARY);
  const [quickOptions, setQuickOptions] = useState<QuickTasbihOption[]>([]);
  const [activeFilter, setActiveFilter] = useState<LogFilter>('all');
  const [tasbihModalVisible, setTasbihModalVisible] = useState<boolean>(false);

  const loadLogData = useCallback(() => {
    try {
      setSummary(AzkarProgressService.getStrictLogSummary());
      setQuickOptions(AzkarProgressService.getQuickTasbihOptions());
    } catch {
      setSummary(EMPTY_SUMMARY);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadLogData();
    }, [loadLogData])
  );

  const filteredSessions = useMemo(() => {
    switch (activeFilter) {
      case 'today':
        return summary.sessions.filter((s) => s.period === 'today');
      case 'week':
        return summary.sessions.filter(
          (s) => s.period === 'today' || s.period === 'week'
        );
      case 'done':
        return summary.sessions.filter((s) => s.status === 'done');
      case 'all':
      default:
        return summary.sessions;
    }
  }, [activeFilter, summary.sessions]);

  const displayedTotal = useMemo(
    () => filteredSessions.reduce((sum, item) => sum + item.count, 0),
    [filteredSessions]
  );

  const handleSelectFilter = useCallback(
    (filter: LogFilter) => {
      if (hapticsEnabled) {
        void Haptics.selectionAsync();
      }
      setActiveFilter(filter);
    },
    [hapticsEnabled]
  );

  const handleOpenTasbihModal = useCallback(() => {
    if (hapticsEnabled) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setTasbihModalVisible(true);
  }, [hapticsEnabled]);

  const handleCloseTasbihModal = useCallback(() => {
    setTasbihModalVisible(false);
    loadLogData();
  }, [loadLogData]);

  const renderLogRow: ListRenderItem<StrictLogSession> = useCallback(
    ({ item, index }) => {
      const isDone = item.status === 'done';
      const isLast = index === filteredSessions.length - 1;

      return (
        <View
          style={[
            styles.tableRow,
            colorStyles.tableRow,
            !isLast && styles.tableRowDivider,
            !isLast && colorStyles.tableRowDivider,
          ]}
        >
          {/* Time Column (Right in RTL) */}
          <View style={styles.colTime}>
            <Text style={[styles.rowDayLabel, colorStyles.rowDayLabel]}>
              {item.dayLabel}
            </Text>
            <Text style={[styles.rowTimeLabel, colorStyles.rowTimeLabel]}>
              {item.timeLabel}
            </Text>
          </View>

          {/* Zikr Column */}
          <View style={styles.colZikr}>
            <Text
              style={[styles.rowZikrText, colorStyles.rowZikrText]}
              numberOfLines={2}
            >
              {item.title}
            </Text>
          </View>

          {/* Count Column */}
          <View style={styles.colCount}>
            <Text
              style={[
                styles.rowCountText,
                isDone
                  ? colorStyles.rowCountDone
                  : colorStyles.rowCountProgress,
              ]}
            >
              {toArabicDigits(item.count)}
            </Text>
          </View>

          {/* Status Column (Left in RTL) */}
          <View style={styles.colStatus}>
            <View
              style={[
                styles.statusBadge,
                isDone
                  ? colorStyles.statusBadgeDone
                  : colorStyles.statusBadgeProgress,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  isDone
                    ? colorStyles.statusBadgeTextDone
                    : colorStyles.statusBadgeTextProgress,
                ]}
              >
                {isDone ? 'مكتمل' : 'جاري'}
              </Text>
            </View>
          </View>
        </View>
      );
    },
    [colorStyles, filteredSessions.length]
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerSections}>
        {/* Compact Summary KPI Strip */}
        <View style={styles.kpiGrid}>
          <View style={[styles.kpiCard, colorStyles.kpiCard]}>
            <View style={styles.kpiTopRow}>
              <Text style={[styles.kpiLabel, colorStyles.kpiLabel]}>
                إجمالي اليوم
              </Text>
              <CalendarBlank
                size={18}
                weight="regular"
                color={isDark ? colors.primaryLight : colors.primary}
              />
            </View>
            <Text style={[styles.kpiValuePrimary, colorStyles.kpiValuePrimary]}>
              {toArabicDigits(summary.todayTotal)}
            </Text>
            <Text style={[styles.kpiSubtext, colorStyles.kpiSubtext]}>
              {formatSessionsCountLabel(summary.todaySessionsCount)}
            </Text>
          </View>

          <View style={[styles.kpiCard, colorStyles.kpiCard]}>
            <View style={styles.kpiTopRow}>
              <Text style={[styles.kpiLabel, colorStyles.kpiLabel]}>
                مجموع الأسبوع
              </Text>
              <Fire size={18} weight="fill" color={colors.gold} />
            </View>
            <Text style={[styles.kpiValueNeutral, colorStyles.kpiValueNeutral]}>
              {toArabicDigits(summary.weekTotal)}
            </Text>
            <Text style={[styles.kpiSubtext, colorStyles.kpiSubtext]}>
              {formatStreakLabel(summary.streakDays)}
            </Text>
          </View>
        </View>

        {/* Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRowContent}
          style={styles.filterScroll}
        >
          {FILTER_OPTIONS.map((option) => {
            const isSelected = activeFilter === option.key;
            return (
              <TouchableOpacity
                key={option.key}
                onPress={() => handleSelectFilter(option.key)}
                activeOpacity={0.8}
                style={[
                  styles.filterPill,
                  colorStyles.filterPill,
                  isSelected && colorStyles.filterPillActive,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    colorStyles.filterPillText,
                    isSelected && colorStyles.filterPillTextActive,
                  ]}
                >
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Table Header */}
        <View style={[styles.tableHeader, colorStyles.tableHeader]}>
          <View style={styles.colTime}>
            <Text style={[styles.tableHeaderText, colorStyles.tableHeaderText]}>
              الوقت
            </Text>
          </View>
          <View style={styles.colZikr}>
            <Text style={[styles.tableHeaderText, colorStyles.tableHeaderText]}>
              الذكر
            </Text>
          </View>
          <View style={styles.colCount}>
            <Text
              style={[
                styles.tableHeaderText,
                styles.tableHeaderTextCenter,
                colorStyles.tableHeaderText,
              ]}
            >
              العدد
            </Text>
          </View>
          <View style={styles.colStatus}>
            <Text
              style={[
                styles.tableHeaderText,
                styles.tableHeaderTextEnd,
                colorStyles.tableHeaderText,
              ]}
            >
              الحالة
            </Text>
          </View>
        </View>
      </View>
    ),
    [
      activeFilter,
      colorStyles,
      colors.gold,
      colors.primary,
      colors.primaryLight,
      handleSelectFilter,
      isDark,
      summary.streakDays,
      summary.todaySessionsCount,
      summary.todayTotal,
      summary.weekTotal,
    ]
  );

  const listEmpty = useMemo(
    () => (
      <View style={[styles.emptyBox, colorStyles.tableRow]}>
        <View style={[styles.emptyIconCircle, colorStyles.emptyIconCircle]}>
          <Sparkle
            size={22}
            weight="duotone"
            color={isDark ? colors.primaryLight : colors.primary}
          />
        </View>
        <Text style={[styles.emptyTitle, colorStyles.emptyTitle]}>
          {summary.sessions.length === 0
            ? 'لا توجد جلسات مسجلة بعد'
            : 'لا توجد جلسات مطابقة للتصفية'}
        </Text>
        <Text style={[styles.emptyHint, colorStyles.emptyHint]}>
          {summary.sessions.length === 0
            ? 'اضغط على «تسبيح» بالأعلى أو اقرأ الأذكار لتظهر سجلاتك هنا'
            : 'جرّب اختيار تصفية أخرى لعرض الجلسات المسجلة'}
        </Text>
      </View>
    ),
    [colorStyles, colors.primary, colors.primaryLight, isDark, summary.sessions.length]
  );

  const listFooter = useMemo(
    () => (
      <View style={[styles.tableFooter, colorStyles.tableFooter]}>
        <Text style={[styles.tableFooterLabel, colorStyles.tableFooterLabel]}>
          إجمالي السجل المعروض
        </Text>
        <Text style={[styles.tableFooterTotal, colorStyles.tableFooterTotal]}>
          {`${toArabicDigits(displayedTotal)} تسبيحة`}
        </Text>
      </View>
    ),
    [colorStyles, displayedTotal]
  );

  return (
    <View style={[styles.container, colorStyles.container]}>
      <Header
        title="سجل الاستغفار"
        subtitle="جدول جلسات التسبيح والاستغفار اليومية"
        leftAction={
          <TouchableOpacity
            onPress={handleOpenTasbihModal}
            activeOpacity={0.85}
            style={[styles.tasbihHeaderButton, colorStyles.tasbihHeaderButton]}
            accessibilityRole="button"
            accessibilityLabel="إضافة تسبيح جديد"
          >
            <Plus size={15} weight="bold" color="#FFFFFF" />
            <Text style={styles.tasbihHeaderButtonText}>تسبيح</Text>
          </TouchableOpacity>
        }
      />

      <FlatList
        data={filteredSessions}
        keyExtractor={(item) => item.id}
        renderItem={renderLogRow}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        ListFooterComponent={listFooter}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />

      <QuickTasbihModal
        visible={tasbihModalVisible}
        options={quickOptions}
        onClose={handleCloseTasbihModal}
        onLogUpdated={loadLogData}
      />
    </View>
  );
}

export default IstigfarScreen;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;
  const surfaceMuted = isDark ? '#17251F' : PALETTE_SURFACE_MUTED;
  const secondaryText = isDark
    ? colors.textMuted
    : PALETTE_ON_SURFACE_SECONDARY;
  const primaryContainer = isDark ? '#172C22' : PALETTE_PRIMARY_CONTAINER;
  const accentContainer = isDark ? '#2B2313' : PALETTE_ACCENT_CONTAINER;
  const accentContainerText = isDark
    ? colors.gold
    : PALETTE_ON_ACCENT_CONTAINER;

  return StyleSheet.create({
    container: {
      backgroundColor: colors.background,
    },
    tasbihHeaderButton: {
      backgroundColor: colors.primary,
      shadowColor: colors.primary,
    },
    kpiCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    kpiLabel: {
      color: colors.textMuted,
    },
    kpiValuePrimary: {
      color: accentPrimary,
    },
    kpiValueNeutral: {
      color: colors.text,
    },
    kpiSubtext: {
      color: secondaryText,
    },
    filterPill: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    filterPillActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    filterPillText: {
      color: secondaryText,
    },
    filterPillTextActive: {
      color: '#FFFFFF',
    },
    tableHeader: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    tableHeaderText: {
      color: secondaryText,
    },
    tableRow: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    tableRowDivider: {
      borderBottomColor: colors.border,
    },
    rowDayLabel: {
      color: colors.text,
    },
    rowTimeLabel: {
      color: colors.textMuted,
    },
    rowZikrText: {
      color: colors.text,
    },
    rowCountDone: {
      color: accentPrimary,
    },
    rowCountProgress: {
      color: colors.text,
    },
    statusBadgeDone: {
      backgroundColor: primaryContainer,
    },
    statusBadgeProgress: {
      backgroundColor: accentContainer,
    },
    statusBadgeTextDone: {
      color: accentPrimary,
    },
    statusBadgeTextProgress: {
      color: accentContainerText,
    },
    emptyIconCircle: {
      backgroundColor: primaryContainer,
    },
    emptyTitle: {
      color: colors.text,
    },
    emptyHint: {
      color: colors.textMuted,
    },
    tableFooter: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    tableFooterLabel: {
      color: secondaryText,
    },
    tableFooterTotal: {
      color: accentPrimary,
    },
  });
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },
  tasbihHeaderButton: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 3,
  },
  tasbihHeaderButtonText: {
    ...typography.labelSm,
    fontFamily: fontFamilies.cairoSemiBold,
    color: '#FFFFFF',
    writingDirection: 'rtl',
  },
  headerSections: {
    gap: 18,
  },
  kpiGrid: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    gap: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  kpiTopRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  kpiLabel: {
    ...typography.labelSm,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  kpiValuePrimary: {
    ...typography.headlineLg,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  kpiValueNeutral: {
    ...typography.headlineLg,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  kpiSubtext: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  filterScroll: {
    direction: 'rtl',
    flexGrow: 0,
  },
  filterRowContent: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillText: {
    ...typography.labelSm,
    fontFamily: fontFamilies.cairoSemiBold,
    writingDirection: 'rtl',
  },
  tableHeader: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  tableHeaderText: {
    ...typography.labelSm,
    fontFamily: fontFamilies.cairoSemiBold,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  tableHeaderTextCenter: {
    textAlign: 'center',
  },
  tableHeaderTextEnd: {
    textAlign: 'left',
  },
  tableRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  tableRowDivider: {
    borderBottomWidth: 1,
  },
  colTime: {
    width: 72,
    alignItems: 'flex-start',
    gap: 2,
  },
  colZikr: {
    flex: 1,
    alignItems: 'flex-start',
  },
  colCount: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colStatus: {
    width: 64,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  rowDayLabel: {
    ...typography.labelSm,
    fontFamily: fontFamilies.cairoSemiBold,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  rowTimeLabel: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  rowZikrText: {
    ...typography.bodyMd,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  rowCountText: {
    ...typography.labelMd,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadgeText: {
    ...typography.labelSm,
    fontFamily: fontFamilies.cairoSemiBold,
    writingDirection: 'rtl',
  },
  emptyBox: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingVertical: 36,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    ...typography.labelLg,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  emptyHint: {
    ...typography.bodyMd,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  tableFooter: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  tableFooterLabel: {
    ...typography.labelSm,
    fontFamily: fontFamilies.cairoSemiBold,
    writingDirection: 'rtl',
  },
  tableFooterTotal: {
    ...typography.labelMd,
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
});
