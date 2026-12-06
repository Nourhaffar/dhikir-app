// Custom header — overrides shared <Header />
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ListRenderItem,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { CaretRight } from 'phosphor-react-native';
import { db } from '../db/database';
import { useAzkarStore } from '../store/useAzkarStore';
import { useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies } from '../theme/typography';
import AzkarCard, { type Azkar } from '../components/AzkarCard';
import type { AzkarStackParamList } from '../navigation/types';

interface CategoryNameRow {
  name: string;
}

export function AzkarDetailScreen() {
  const { colors, mode } = useTheme();
  const colorStyles = useMemo(
    () => makeColorStyles(colors, mode === 'dark'),
    [colors, mode]
  );

  const navigation =
    useNavigation<NativeStackNavigationProp<AzkarStackParamList>>();
  const route = useRoute<RouteProp<AzkarStackParamList, 'AzkarDetail'>>();
  const { category_id, categoryName } = route.params;

  const progressMap = useAzkarStore((state) => state.progress);
  const hapticsEnabled = useSettings((state) => state.haptics === 'true');

  const [resolvedCategoryName, setResolvedCategoryName] = useState<string>(
    categoryName ?? ''
  );
  const [azkarList, setAzkarList] = useState<Azkar[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const azkarListRef = useRef<Azkar[]>([]);
  const checkedIdsRef = useRef<Set<number>>(new Set());
  const categoryNameRef = useRef<string | undefined>(categoryName);
  categoryNameRef.current = categoryName;

  const progress = useSharedValue(0);
  const bannerOpacity = useSharedValue(0);

  // Fetch category azkar from SQLite, initialize Zustand cache, and persist unchecked progress on unmount
  useEffect(() => {
    setLoading(true);
    try {
      const catRow = db.getFirstSync<CategoryNameRow>(
        'SELECT name FROM category WHERE category_id = ?',
        [category_id]
      );
      setResolvedCategoryName(catRow?.name ?? categoryNameRef.current ?? '');

      const rows = db.getAllSync<Azkar>(
        'SELECT a.azkar_id, a.count, a.checked, a.current_progress, d.content, d.name FROM azkar a JOIN azkar_description d ON a.azkar_id = d.azkar_id WHERE a.category_id = ? AND d.language = 0',
        [category_id]
      );

      const { setProgress } = useAzkarStore.getState();
      const nextCheckedIds = new Set<number>();

      for (const row of rows) {
        const isChecked = row.checked === 1 || row.checked === true;
        if (isChecked) {
          nextCheckedIds.add(row.azkar_id);
          setProgress(row.azkar_id, row.count);
        } else {
          const initialProgress = Math.max(
            0,
            Math.min(row.current_progress ?? 0, row.count)
          );
          setProgress(row.azkar_id, initialProgress);
        }
      }

      checkedIdsRef.current = nextCheckedIds;
      azkarListRef.current = rows;
      setAzkarList(rows);
    } finally {
      setLoading(false);
    }

    return () => {
      const cachedProgress = useAzkarStore.getState().progress;
      const itemsToPersist = azkarListRef.current;
      const completedIds = checkedIdsRef.current;

      if (itemsToPersist.length === 0) {
        return;
      }

      db.withTransactionSync(() => {
        const stmt = db.prepareSync(
          'UPDATE azkar SET current_progress = ? WHERE azkar_id = ?'
        );
        try {
          for (const item of itemsToPersist) {
            if (completedIds.has(item.azkar_id)) {
              continue;
            }
            const currentCount = cachedProgress[item.azkar_id];
            if (currentCount !== undefined) {
              stmt.executeSync([currentCount, item.azkar_id]);
            }
          }
        } finally {
          stmt.finalizeSync();
        }
      });
    };
  }, [category_id]);

  const totalCount = azkarList.length;

  const completedCount = useMemo(() => {
    let completed = 0;
    for (const item of azkarList) {
      if ((progressMap[item.azkar_id] ?? 0) >= item.count) {
        completed += 1;
      }
    }
    return completed;
  }, [azkarList, progressMap]);

  const progressRatio = totalCount > 0 ? completedCount / totalCount : 0;
  const isAllCompleted = totalCount > 0 && completedCount === totalCount;

  // Animate progress bar width smoothly as azkar items are completed
  useEffect(() => {
    progress.value = withTiming(progressRatio, { duration: 250 });
  }, [progress, progressRatio]);

  // Fade in celebratory banner when all azkar in this category are completed
  useEffect(() => {
    bannerOpacity.value = isAllCompleted ? withTiming(1, { duration: 300 }) : 0;
  }, [bannerOpacity, isAllCompleted]);

  const handleTapAzkar = useCallback(
    (azkarId: number, target: number) => {
      const store = useAzkarStore.getState();
      const current = store.progress[azkarId] ?? 0;
      if (current >= target) {
        return;
      }

      store.increment(azkarId);
      const nextProgress =
        useAzkarStore.getState().progress[azkarId] ?? current + 1;

      if (nextProgress === target) {
        checkedIdsRef.current.add(azkarId);
        db.runSync(
          'UPDATE azkar SET checked = 1, current_progress = count WHERE azkar_id = ?',
          [azkarId]
        );
        if (hapticsEnabled) {
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success
          );
        }
      }
    },
    [hapticsEnabled]
  );

  // Keep per-item callbacks stable so React.memo on AzkarCard avoids extra renders
  const tapHandlers = useMemo(() => {
    const handlers: Record<number, () => void> = {};
    for (const item of azkarList) {
      handlers[item.azkar_id] = () =>
        handleTapAzkar(item.azkar_id, item.count);
    }
    return handlers;
  }, [azkarList, handleTapAzkar]);

  const handleGoBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const progressAnimatedStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  const bannerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: bannerOpacity.value,
  }));

  const renderAzkarItem: ListRenderItem<Azkar> = useCallback(
    ({ item }) => (
      <AzkarCard
        title={item.name ?? undefined}
        text={item.content}
        target={item.count}
        current={progressMap[item.azkar_id] ?? 0}
        onTap={tapHandlers[item.azkar_id]}
      />
    ),
    [progressMap, tapHandlers]
  );

  const renderEmptyState = useCallback(
    () => (
      <View style={styles.emptyContainer}>
        <Text style={[styles.emptyText, colorStyles.emptyText]}>
          لا توجد أذكار في هذا القسم
        </Text>
      </View>
    ),
    [colorStyles]
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, colorStyles.safeArea]}
      edges={['top']}
    >
      <View style={[styles.headerContainer, colorStyles.headerContainer]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            onPress={handleGoBack}
            style={[styles.backButton, colorStyles.backButton]}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="رجوع"
          >
            <CaretRight size={24} weight="bold" color={colors.text} />
          </TouchableOpacity>

          <Text
            style={[styles.headerTitle, colorStyles.headerTitle]}
            numberOfLines={1}
          >
            {resolvedCategoryName}
          </Text>

          <View
            style={[
              styles.progressSummaryBadge,
              colorStyles.progressSummaryBadge,
            ]}
          >
            <Text
              style={[
                styles.progressSummaryText,
                colorStyles.progressSummaryText,
              ]}
            >
              {`${completedCount} / ${totalCount}`}
            </Text>
          </View>
        </View>

        <View style={[styles.progressTrack, colorStyles.progressTrack]}>
          <Animated.View
            style={[
              styles.progressFill,
              colorStyles.progressFill,
              progressAnimatedStyle,
            ]}
          />
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={azkarList}
          keyExtractor={(item) => String(item.azkar_id)}
          renderItem={renderAzkarItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={renderEmptyState}
          showsVerticalScrollIndicator={false}
        />
      )}

      {isAllCompleted ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.completionBanner,
            colorStyles.completionBanner,
            bannerAnimatedStyle,
          ]}
        >
          <Text
            style={[
              styles.completionBannerText,
              colorStyles.completionBannerText,
            ]}
          >
            {`أتممت أذكار ${resolvedCategoryName} 🤲`}
          </Text>
        </Animated.View>
      ) : null}
    </SafeAreaView>
  );
}

export default AzkarDetailScreen;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;

  return StyleSheet.create({
    safeArea: {
      backgroundColor: colors.background,
    },
    headerContainer: {
      backgroundColor: colors.card,
      borderBottomColor: colors.border,
    },
    backButton: {
      backgroundColor: colors.background,
      borderColor: colors.border,
    },
    headerTitle: {
      color: colors.text,
    },
    progressSummaryBadge: {
      backgroundColor: colors.background,
      borderColor: colors.border,
    },
    progressSummaryText: {
      color: accentPrimary,
    },
    progressTrack: {
      backgroundColor: colors.border,
    },
    progressFill: {
      backgroundColor: colors.primary,
    },
    emptyText: {
      color: colors.textMuted,
    },
    completionBanner: {
      backgroundColor: colors.primary,
      borderColor: colors.gold,
      shadowColor: colors.text,
    },
    completionBannerText: {
      color: '#FFFFFF',
    },
  });
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    fontFamily: fontFamilies.cairoBold,
    fontSize: 19,
    textAlign: 'right',
    writingDirection: 'rtl',
    marginHorizontal: 8,
  },
  progressSummaryBadge: {
    minWidth: 52,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressSummaryText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    direction: 'rtl',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: 16,
    paddingBottom: 88,
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  emptyText: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 16,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  completionBanner: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completionBannerText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 16,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
});
