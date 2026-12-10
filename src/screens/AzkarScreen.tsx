import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ListRenderItem,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  FadeInDown,
  LinearTransition,
} from 'react-native-reanimated';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import {
  Bed,
  BookOpenText,
  CaretLeft,
  HandsPraying,
  MagnifyingGlass,
  MoonStars,
  Mosque,
  Plus,
  Sparkle,
  Sun,
  SunHorizon,
  X,
  type Icon as PhosphorIcon,
} from 'phosphor-react-native';
import {
  type CategoryRow,
  db,
  insertZikr,
  type NewZikrInput,
} from '../db/database';
import { AzkarProgressService } from '../services/AzkarProgressService';
import { useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import AddZikrModal from '../components/AddZikrModal';
import Header from '../components/Header';
import { CategoryStarWatermark } from '../components/IslamicCardArt';
import type { AzkarStackParamList } from '../navigation/types';
import { toArabicDigits } from '../utils/arabicDigits';

interface CategorySummary {
  category_id: number;
  name: string;
  is_daily: number;
  count: number;
  completedCount: number;
  completionPercentage: number;
}

interface CategoryCountRow {
  category_id: number;
  count: number;
}

interface AzkarSearchResult {
  azkar_id: number;
  category_id: number;
  count: number | null;
  is_daily: number;
  content: string;
  name: string | null;
  category_name: string;
}

const HORIZONTAL_PADDING = 20;

// Stitch design system surface tints complementing src/theme/colors.ts
const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_ACCENT_CONTAINER = '#FFEFCE';
const PALETTE_ON_ACCENT_CONTAINER = '#3D2E00';
const PALETTE_SURFACE_MUTED = '#F4F0E8';
const PALETTE_ON_SURFACE_SECONDARY = '#484741';
const PALETTE_OUTLINE = '#C9C6BF';

type CategoryBadgeTone = 'accent' | 'primary' | 'muted';

function getCategoryBadgeTone(category: string): CategoryBadgeTone {
  if (
    category.includes('صباح') ||
    category.includes('استيقاظ') ||
    category.includes('دعاء') ||
    category.includes('أدعية') ||
    category.includes('عامة')
  ) {
    return 'accent';
  }
  if (
    category.includes('مساء') ||
    category.includes('صلاة') ||
    category.includes('استغفار') ||
    category.includes('تسبيح')
  ) {
    return 'primary';
  }
  return 'muted';
}

/**
 * Maps an Arabic Azkar category name to its Phosphor icon component.
 */
function getCategoryIcon(category: string): PhosphorIcon {
  if (category.includes('صباح')) return SunHorizon;
  if (category.includes('استيقاظ')) return Sun;
  if (category.includes('مساء')) return MoonStars;
  if (category.includes('نوم')) return Bed;
  if (category.includes('صلاة')) return Mosque;
  if (category.includes('استغفار') || category.includes('تسبيح')) return Sparkle;
  if (
    category.includes('دعاء') ||
    category.includes('أدعية') ||
    category.includes('عامة')
  ) {
    return HandsPraying;
  }
  return BookOpenText;
}

function getCategorySubtitle(category: string, isDaily: boolean): string {
  if (category.includes('صباح')) return 'حصن المسلم وبداية يوم مبارك';
  if (category.includes('مساء')) return 'طمأنينة وسكينة قبل الغروب';
  if (category.includes('نوم')) return 'أدعية السكينة والحفظ قبل المنام';
  if (category.includes('صلاة')) return 'الاستغفار والتسبيح والتهليل بعد الفريضة';
  if (category.includes('استيقاظ')) return 'الحمد والشكر على نعمة الحياة والعافية';
  if (category.includes('استغفار') || category.includes('تسبيح')) {
    return 'كلمات خفيفات في الذكر والاستغفار';
  }
  if (
    category.includes('دعاء') ||
    category.includes('أدعية') ||
    category.includes('عامة')
  ) {
    return 'جوامع الدعاء من القرآن والسنة النبوية';
  }
  return isDaily
    ? 'أذكار يومية مضافة لقائمة المتابعة'
    : 'أذكار وأدعية عامة للتذكير';
}

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

/**
 * Strips Arabic diacritics and normalizes hamza/alef/taa-marbuta forms so
 * plain-text queries match vocalized dhikr entries.
 */
function normalizeArabicForSearch(value: string): string {
  return value
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function formatDhikrCountLabel(count: number, categoryName: string): string {
  const arCount = toArabicDigits(count);
  const isDuaCategory =
    categoryName.includes('دعاء') || categoryName.includes('أدعية');

  if (isDuaCategory) {
    if (count === 0) return 'لا توجد أدعية';
    if (count === 1) return 'دعاء واحد';
    if (count === 2) return 'دعاءان';
    if (count >= 11) return `${arCount} دعاءً`;
    return `${arCount} أدعية`;
  }

  if (count === 0) return 'لا توجد أذكار';
  if (count === 1) return 'ذكر واحد';
  if (count === 2) return 'ذكران';
  if (count >= 11) return `${arCount} ذكراً`;
  return `${arCount} أذكار`;
}

function formatDurationLabel(count: number): string {
  const minutes = Math.max(1, Math.ceil(count / 2));
  if (minutes === 1) return 'دقيقة واحدة';
  if (minutes === 2) return 'دقيقتان';
  if (minutes >= 11) return `${toArabicDigits(minutes)} دقيقة`;
  return `${toArabicDigits(minutes)} دقائق`;
}

export function AzkarScreen() {
  const { colors, mode } = useTheme();
  const colorStyles = useMemo(
    () => makeColorStyles(colors, mode === 'dark'),
    [colors, mode]
  );

  const navigation =
    useNavigation<NativeStackNavigationProp<AzkarStackParamList>>();
  const vibrationEnabled = useSettings((state) => state.haptics === 'true');

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [allCategories, setAllCategories] = useState<CategoryRow[]>([]);
  const [searchResults, setSearchResults] = useState<AzkarSearchResult[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isAddModalVisible, setIsAddModalVisible] = useState<boolean>(false);
  const [refreshKey, setRefreshKey] = useState<number>(0);

  const isSearching = debouncedQuery.length > 0;

  // Debounce search input by 300ms
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 300);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [searchQuery]);

  // Fetch categories or filtered azkar from SQLite based on search query
  const fetchAzkarData = useCallback(() => {
    setLoading(true);
    try {
      const categoryRows = db.getAllSync<CategoryRow>(
        'SELECT category_id, name, is_daily FROM category ORDER BY category_id ASC'
      );
      setAllCategories(categoryRows);

      if (debouncedQuery.length === 0) {
        const countRows = db.getAllSync<CategoryCountRow>(
          'SELECT category_id, COUNT(*) AS count FROM azkar_to_category GROUP BY category_id'
        );
        const countByCategory = new Map<number, number>();
        for (const row of countRows) {
          countByCategory.set(row.category_id, row.count);
        }

        const merged: CategorySummary[] = categoryRows.map((cat) => {
          const total = countByCategory.get(cat.category_id) ?? 0;
          if (cat.is_daily !== 1) {
            return {
              category_id: cat.category_id,
              name: cat.name,
              is_daily: cat.is_daily,
              count: total,
              completedCount: 0,
              completionPercentage: 0,
            };
          }

          const completionPercentage = AzkarProgressService.getCategoryProgress(
            cat.category_id
          );
          const details = AzkarProgressService.getCategoryProgressDetails(
            cat.category_id
          );
          return {
            category_id: cat.category_id,
            name: cat.name,
            is_daily: cat.is_daily,
            count: total || details.total,
            completedCount: details.completed,
            completionPercentage,
          };
        });
        setCategories(merged);
      } else {
        const rows = db.getAllSync<AzkarSearchResult>(
          `SELECT a.azkar_id, atc.category_id, atc.count, c.is_daily, d.content, a.name, c.name AS category_name
           FROM azkar a
           JOIN azkar_description d ON a.azkar_id = d.azkar_id
           JOIN azkar_to_category atc ON a.azkar_id = atc.azkar_id
           JOIN category c ON atc.category_id = c.category_id
           WHERE d.language = 0
           ORDER BY a.azkar_id ASC`
        );
        const normalizedQuery = normalizeArabicForSearch(debouncedQuery);
        const filtered =
          normalizedQuery.length === 0
            ? []
            : rows.filter((row) => {
                const name = normalizeArabicForSearch(row.name ?? '');
                const content = normalizeArabicForSearch(row.content ?? '');
                const categoryName = normalizeArabicForSearch(
                  row.category_name ?? ''
                );
                return (
                  name.includes(normalizedQuery) ||
                  content.includes(normalizedQuery) ||
                  categoryName.includes(normalizedQuery)
                );
              });
        setSearchResults(filtered);
      }
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery]);

  useEffect(() => {
    fetchAzkarData();
  }, [fetchAzkarData, refreshKey]);

  useFocusEffect(
    useCallback(() => {
      fetchAzkarData();
    }, [fetchAzkarData])
  );

  const handleOpenCategory = useCallback(
    (category_id: number) => {
      navigation.navigate('AzkarDetail', { category_id });
    },
    [navigation]
  );

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
    setDebouncedQuery('');
  }, []);

  const handleSubmitSearch = useCallback(() => {
    setDebouncedQuery(searchQuery.trim());
  }, [searchQuery]);

  const handleOpenAddModal = useCallback(() => {
    setIsAddModalVisible(true);
  }, []);

  const handleCloseAddModal = useCallback(() => {
    setIsAddModalVisible(false);
  }, []);

  const handleSaveZikr = useCallback(
    (input: NewZikrInput) => {
      insertZikr(input);
      if (vibrationEnabled) {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        );
      }
      setIsAddModalVisible(false);
      setRefreshKey((prev) => prev + 1);
    },
    [vibrationEnabled]
  );

  const isDark = mode === 'dark';

  const renderCategoryItem: ListRenderItem<CategorySummary> = useCallback(
    ({ item, index }) => {
      const CategoryIcon = getCategoryIcon(item.name);
      const badgeTone = getCategoryBadgeTone(item.name);
      const staggerDelay = Math.min(index * 40, 400);

      const cardAccentBorderStyle =
        badgeTone === 'accent'
          ? colorStyles.categoryCardAccentBorder
          : badgeTone === 'primary'
            ? colorStyles.categoryCardPrimaryBorder
            : colorStyles.categoryCardMutedBorder;

      const badgeStyle =
        badgeTone === 'accent'
          ? colorStyles.iconBoxAccent
          : badgeTone === 'primary'
            ? colorStyles.iconBoxPrimary
            : colorStyles.iconBoxMuted;

      const iconColor =
        badgeTone === 'accent'
          ? isDark
            ? colors.gold
            : PALETTE_ON_ACCENT_CONTAINER
          : badgeTone === 'primary'
            ? isDark
              ? colors.primaryLight
              : colors.primary
            : isDark
              ? colors.textMuted
              : PALETTE_ON_SURFACE_SECONDARY;

      const watermarkColor =
        badgeTone === 'accent'
          ? colors.gold
          : badgeTone === 'primary'
            ? isDark
              ? colors.primaryLight
              : colors.primary
            : isDark
              ? colors.textMuted
              : PALETTE_ON_SURFACE_SECONDARY;

      const watermarkOpacity =
        badgeTone === 'accent'
          ? isDark
            ? 0.12
            : 0.08
          : badgeTone === 'primary'
            ? isDark
              ? 0.11
              : 0.07
            : isDark
              ? 0.09
              : 0.06;

      const isDaily = item.is_daily === 1;
      const isCompleted =
        isDaily && item.count > 0 && item.completedCount >= item.count;
      const hasProgress = isDaily && item.completedCount > 0 && !isCompleted;

      const subtitle = getCategorySubtitle(item.name, isDaily);
      const countLabel = formatDhikrCountLabel(item.count, item.name);
      const secondaryMetaLabel = !isDaily
        ? 'متجدد'
        : isCompleted
          ? 'مكتمل'
          : hasProgress
            ? `${toArabicDigits(item.completedCount)}/${toArabicDigits(item.count)} مكتمل`
            : formatDurationLabel(item.count);

      return (
        <Animated.View
          entering={FadeInDown.duration(300).delay(staggerDelay)}
        >
          <TouchableOpacity
            onPress={() => handleOpenCategory(item.category_id)}
            activeOpacity={0.8}
            style={[
              styles.categoryCard,
              colorStyles.categoryCard,
              cardAccentBorderStyle,
            ]}
            accessibilityRole="button"
            accessibilityLabel={`${item.name}، ${countLabel}، ${secondaryMetaLabel}`}
          >
            <CategoryStarWatermark
              color={watermarkColor}
              opacity={watermarkOpacity}
            />

            <View style={styles.cardMainRow}>
              <View style={[styles.iconBox, badgeStyle]}>
                <CategoryIcon
                  size={24}
                  weight="duotone"
                  color={iconColor}
                />
              </View>

              <View style={styles.categoryTextGroup}>
                <Text
                  style={[styles.categoryTitle, colorStyles.categoryTitle]}
                  numberOfLines={1}
                >
                  {item.name}
                </Text>
                <Text
                  style={[styles.categorySubtitle, colorStyles.categorySubtitle]}
                  numberOfLines={1}
                >
                  {subtitle}
                </Text>
                <View style={styles.metaRow}>
                  <Text style={[styles.metaText, colorStyles.metaText]}>
                    {countLabel}
                  </Text>
                  <Text
                    style={[styles.metaDot, colorStyles.metaDot]}
                    aria-hidden
                  >
                    •
                  </Text>
                  <Text
                    style={[
                      styles.metaText,
                      isCompleted
                        ? colorStyles.metaTextCompleted
                        : hasProgress
                          ? colorStyles.metaTextProgress
                          : colorStyles.metaText,
                    ]}
                  >
                    {secondaryMetaLabel}
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.chevronCircle, colorStyles.chevronCircle]}>
              <CaretLeft
                size={18}
                weight="bold"
                color={isDark ? colors.textMuted : PALETTE_ON_SURFACE_SECONDARY}
              />
            </View>
          </TouchableOpacity>
        </Animated.View>
      );
    },
    [
      colorStyles,
      colors.gold,
      colors.primary,
      colors.primaryLight,
      colors.textMuted,
      handleOpenCategory,
      isDark,
    ]
  );

  const renderSearchItem: ListRenderItem<AzkarSearchResult> = useCallback(
    ({ item, index }) => {
      const staggerDelay = Math.min(index * 40, 400);

      return (
        <Animated.View
          entering={FadeInDown.duration(300).delay(staggerDelay)}
        >
          <TouchableOpacity
            onPress={() => handleOpenCategory(item.category_id)}
            activeOpacity={0.8}
            style={[styles.searchResultCard, colorStyles.searchResultCard]}
            accessibilityRole="button"
          >
            <View style={styles.searchResultHeader}>
              <View
                style={[styles.searchCategoryPill, colorStyles.searchCategoryPill]}
              >
                <Text
                  style={[
                    styles.searchResultCategory,
                    colorStyles.searchResultCategory,
                  ]}
                >
                  {item.category_name}
                </Text>
              </View>
              {item.is_daily === 1 && item.count !== null ? (
                <View style={[styles.searchCountPill, colorStyles.searchCountPill]}>
                  <Text
                    style={[styles.searchResultCount, colorStyles.searchResultCount]}
                  >{`${toArabicDigits(item.count)}×`}</Text>
                </View>
              ) : null}
            </View>
            {item.name && item.name.trim().length > 0 ? (
              <Text
                style={[styles.searchResultTitle, colorStyles.searchResultTitle]}
                numberOfLines={1}
              >
                {item.name}
              </Text>
            ) : null}
            <Text
              style={[styles.searchResultText, colorStyles.searchResultText]}
              numberOfLines={3}
            >
              {item.content}
            </Text>
          </TouchableOpacity>
        </Animated.View>
      );
    },
    [colorStyles, handleOpenCategory]
  );

  const renderEmptyState = useCallback(
    () => (
      <View style={styles.emptyContainer}>
        <Text style={[styles.emptyText, colorStyles.emptyText]}>
          {isSearching ? 'لا توجد نتائج مطابقة للبحث' : 'لا توجد أذكار في هذا القسم'}
        </Text>
      </View>
    ),
    [colorStyles, isSearching]
  );

  return (
    <View style={[styles.container, colorStyles.container]}>
      <Header
        title="الأذكار والأدعية"
        subtitle="اختر قسماً للقراءة والتسبيح اليومي"
        leftAction={
          <TouchableOpacity
            onPress={handleOpenAddModal}
            activeOpacity={0.85}
            style={[styles.addButton, colorStyles.addButton]}
            accessibilityRole="button"
            accessibilityLabel="إضافة ذكر جديد"
          >
            <Plus size={22} weight="bold" color="#FFFFFF" />
          </TouchableOpacity>
        }
      />

      <View style={[styles.searchContainer, colorStyles.searchContainer]}>
        <MagnifyingGlass size={18} weight="regular" color={colors.textMuted} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="ابحث عن ذكر أو دعاء..."
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, colorStyles.searchInput]}
          textAlign="right"
          returnKeyType="search"
          onSubmitEditing={handleSubmitSearch}
          autoCorrect={false}
        />
        {searchQuery.length > 0 ? (
          <TouchableOpacity
            onPress={handleClearSearch}
            style={styles.clearButton}
            accessibilityRole="button"
            accessibilityLabel="مسح البحث"
          >
            <X size={16} weight="bold" color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : isSearching ? (
        <Animated.FlatList
          key="search-results-list"
          data={searchResults}
          keyExtractor={(item) => `${item.azkar_id}-${item.category_id}`}
          renderItem={renderSearchItem}
          itemLayoutAnimation={LinearTransition.duration(250)}
          contentContainerStyle={styles.searchListContent}
          ListEmptyComponent={renderEmptyState}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <FlatList
          key="categories-list"
          data={categories}
          keyExtractor={(item) => String(item.category_id)}
          renderItem={renderCategoryItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={renderEmptyState}
          showsVerticalScrollIndicator={false}
        />
      )}

      <AddZikrModal
        visible={isAddModalVisible}
        categories={allCategories}
        onClose={handleCloseAddModal}
        onSave={handleSaveZikr}
      />
    </View>
  );
}

export default AzkarScreen;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const primaryContainer = isDark ? '#172C22' : PALETTE_PRIMARY_CONTAINER;
  const accentContainer = isDark ? '#2B2313' : PALETTE_ACCENT_CONTAINER;
  const onAccentContainer = isDark ? colors.gold : PALETTE_ON_ACCENT_CONTAINER;
  const surfaceMuted = isDark ? '#1A2B23' : PALETTE_SURFACE_MUTED;
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;

  return StyleSheet.create({
    container: {
      backgroundColor: colors.background,
    },
    addButton: {
      backgroundColor: colors.primary,
      shadowColor: colors.primary,
    },
    searchContainer: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    searchInput: {
      color: colors.text,
    },
    categoryCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    categoryCardAccentBorder: {
      borderRightColor: colors.gold,
    },
    categoryCardPrimaryBorder: {
      borderRightColor: colors.primary,
    },
    categoryCardMutedBorder: {
      borderRightColor: isDark ? '#3B4D44' : PALETTE_OUTLINE,
    },
    iconBoxPrimary: {
      backgroundColor: primaryContainer,
      borderColor: isDark ? 'rgba(40, 154, 96, 0.25)' : 'rgba(15, 81, 50, 0.15)',
    },
    iconBoxAccent: {
      backgroundColor: accentContainer,
      borderColor: isDark ? 'rgba(212, 175, 55, 0.25)' : 'rgba(201, 162, 39, 0.2)',
    },
    iconBoxMuted: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    categoryTitle: {
      color: colors.text,
    },
    categorySubtitle: {
      color: isDark ? colors.textMuted : PALETTE_ON_SURFACE_SECONDARY,
    },
    metaText: {
      color: colors.textMuted,
    },
    metaTextProgress: {
      color: accentPrimary,
    },
    metaTextCompleted: {
      color: onAccentContainer,
    },
    metaDot: {
      color: isDark ? colors.border : PALETTE_OUTLINE,
    },
    chevronCircle: {
      backgroundColor: surfaceMuted,
    },
    searchResultCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    searchCategoryPill: {
      backgroundColor: primaryContainer,
    },
    searchResultCategory: {
      color: accentPrimary,
    },
    searchCountPill: {
      backgroundColor: accentContainer,
    },
    searchResultCount: {
      color: onAccentContainer,
    },
    searchResultTitle: {
      color: accentPrimary,
    },
    searchResultText: {
      color: colors.text,
    },
    emptyText: {
      color: colors.textMuted,
    },
  });
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 3,
  },
  searchContainer: {
    marginTop: 8,
    marginHorizontal: HORIZONTAL_PADDING,
    marginBottom: 18,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 48,
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 15,
    writingDirection: 'rtl',
    paddingVertical: 0,
  },
  clearButton: {
    padding: 4,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingBottom: 28,
    gap: 12,
    flexGrow: 1,
  },
  categoryCard: {
    position: 'relative',
    overflow: 'hidden',
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderWidth: 1,
    borderRightWidth: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  cardMainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  categoryTextGroup: {
    gap: 4,
    flex: 1,
    minWidth: 0,
  },
  categoryTitle: {
    ...typography.headlineSm,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  categorySubtitle: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
  },
  metaText: {
    fontFamily: fontFamilies.cairoMedium,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
  metaDot: {
    fontSize: 12,
    lineHeight: 16,
  },
  chevronCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  searchListContent: {
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingBottom: 28,
    gap: 12,
    flexGrow: 1,
  },
  searchResultCard: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  searchResultHeader: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  searchCategoryPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  searchResultCategory: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 12,
    writingDirection: 'rtl',
  },
  searchCountPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  searchResultCount: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  searchResultTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'right',
    writingDirection: 'rtl',
    marginBottom: 4,
  },
  searchResultText: {
    fontFamily: fontFamilies.tajawalMedium,
    fontSize: 16,
    lineHeight: 28,
    textAlign: 'right',
    writingDirection: 'rtl',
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
});
