import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ListRenderItem,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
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
  HandsPraying,
  MagnifyingGlass,
  MoonStars,
  Mosque,
  Plus,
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
import { useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import AddZikrModal from '../components/AddZikrModal';
import Header from '../components/Header';
import type { AzkarStackParamList } from '../navigation/types';
import { toArabicDigits } from '../utils/arabicDigits';

interface CategorySummary {
  category_id: number;
  name: string;
  language: number;
  count: number;
}

interface CategoryCountRow {
  category_id: number;
  count: number;
}

interface AzkarSearchResult {
  azkar_id: number;
  category_id: number;
  count: number;
  content: string;
  name: string | null;
  category_name: string;
}

const HORIZONTAL_PADDING = 20;
const GRID_GAP = 14;

// Stitch design system surface tints complementing src/theme/colors.ts
const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_ACCENT_CONTAINER = '#FFEFCE';
const PALETTE_ON_ACCENT_CONTAINER = '#3D2E00';
const PALETTE_SURFACE_MUTED = '#F4F0E8';
const PALETTE_ON_SURFACE_SECONDARY = '#484741';

type CategoryBadgeTone = 'accent' | 'primary' | 'muted';

function getCategoryBadgeTone(category: string): CategoryBadgeTone {
  if (
    category.includes('صباح') ||
    category.includes('دعاء') ||
    category.includes('أدعية')
  ) {
    return 'accent';
  }
  if (category.includes('مساء') || category.includes('صلاة')) {
    return 'primary';
  }
  return 'muted';
}

/**
 * Maps an Arabic Azkar category name to its Phosphor icon component.
 */
function getCategoryIcon(category: string): PhosphorIcon {
  if (category.includes('صباح')) return SunHorizon;
  if (category.includes('مساء')) return MoonStars;
  if (category.includes('نوم')) return Bed;
  if (category.includes('صلاة')) return Mosque;
  if (category.includes('دعاء') || category.includes('أدعية')) {
    return HandsPraying;
  }
  return BookOpenText;
}

function formatDhikrCountLabel(count: number): string {
  const arCount = toArabicDigits(count);
  if (count >= 11) {
    return `${arCount} ذكراً`;
  }
  if (count >= 3) {
    return `${arCount} أذكار`;
  }
  if (count === 2) {
    return 'ذكران';
  }
  return `${arCount} ذكر`;
}

export function AzkarScreen() {
  const { colors, mode } = useTheme();
  const colorStyles = useMemo(
    () => makeColorStyles(colors, mode === 'dark'),
    [colors, mode]
  );

  const navigation =
    useNavigation<NativeStackNavigationProp<AzkarStackParamList>>();
  const { width } = useWindowDimensions();
  const vibrationEnabled = useSettings((state) => state.haptics === 'true');

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [searchResults, setSearchResults] = useState<AzkarSearchResult[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isAddModalVisible, setIsAddModalVisible] = useState<boolean>(false);
  const [refreshKey, setRefreshKey] = useState<number>(0);

  const isSearching = debouncedQuery.length > 0;
  const cardWidth = (width - HORIZONTAL_PADDING * 2 - GRID_GAP) / 2;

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
      if (debouncedQuery.length === 0) {
        const categoryRows = db.getAllSync<CategoryRow>(
          'SELECT * FROM category'
        );
        const countRows = db.getAllSync<CategoryCountRow>(
          'SELECT category_id, COUNT(*) AS count FROM azkar GROUP BY category_id'
        );
        const countByCategory = new Map<number, number>();
        for (const row of countRows) {
          countByCategory.set(row.category_id, row.count);
        }

        const merged: CategorySummary[] = categoryRows.map((cat) => ({
          category_id: cat.category_id,
          name: cat.name,
          language: cat.language,
          count: countByCategory.get(cat.category_id) ?? 0,
        }));
        setCategories(merged);
      } else {
        const pattern = `%${debouncedQuery}%`;
        const rows = db.getAllSync<AzkarSearchResult>(
          `SELECT a.azkar_id, a.category_id, a.count, d.content, d.name, c.name AS category_name
           FROM azkar a
           JOIN azkar_description d ON a.azkar_id = d.azkar_id
           JOIN category c ON a.category_id = c.category_id
           WHERE d.language = 0
             AND (d.name LIKE ? OR d.content LIKE ? OR c.name LIKE ?)
           ORDER BY a.azkar_id ASC`,
          [pattern, pattern, pattern]
        );
        setSearchResults(rows);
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
  }, []);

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

  const categoryNames = useMemo(
    () => categories.map((item) => item.name),
    [categories]
  );

  const isDark = mode === 'dark';

  const renderCategoryItem: ListRenderItem<CategorySummary> = useCallback(
    ({ item, index }) => {
      const CategoryIcon = getCategoryIcon(item.name);
      const badgeTone = getCategoryBadgeTone(item.name);
      const staggerDelay = Math.min(index * 40, 400);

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

      return (
        <Animated.View
          entering={FadeInDown.duration(300).delay(staggerDelay)}
        >
          <TouchableOpacity
            onPress={() => handleOpenCategory(item.category_id)}
            activeOpacity={0.8}
            style={[styles.categoryCard, colorStyles.categoryCard, { width: cardWidth }]}
            accessibilityRole="button"
          >
            <View style={[styles.iconBox, badgeStyle]}>
              <CategoryIcon
                size={22}
                weight="duotone"
                color={iconColor}
              />
            </View>
            <View style={styles.categoryTextGroup}>
              <Text
                style={[styles.categoryTitle, colorStyles.categoryTitle]}
                numberOfLines={2}
              >
                {item.name}
              </Text>
              <Text style={[styles.countText, colorStyles.countText]}>
                {formatDhikrCountLabel(item.count)}
              </Text>
            </View>
          </TouchableOpacity>
        </Animated.View>
      );
    },
    [
      cardWidth,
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
              <View style={[styles.searchCountPill, colorStyles.searchCountPill]}>
                <Text
                  style={[styles.searchResultCount, colorStyles.searchResultCount]}
                >{`${toArabicDigits(item.count)}×`}</Text>
              </View>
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
          لا توجد أذكار في هذا القسم
        </Text>
      </View>
    ),
    [colorStyles]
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
          data={searchResults}
          keyExtractor={(item) => String(item.azkar_id)}
          renderItem={renderSearchItem}
          itemLayoutAnimation={LinearTransition.duration(250)}
          contentContainerStyle={styles.searchListContent}
          ListEmptyComponent={renderEmptyState}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <Animated.FlatList
          data={categories}
          keyExtractor={(item) => String(item.category_id)}
          renderItem={renderCategoryItem}
          itemLayoutAnimation={LinearTransition.duration(250)}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.gridContent}
          ListEmptyComponent={renderEmptyState}
          showsVerticalScrollIndicator={false}
        />
      )}

      <AddZikrModal
        visible={isAddModalVisible}
        categories={categoryNames}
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
    iconBoxPrimary: {
      backgroundColor: primaryContainer,
    },
    iconBoxAccent: {
      backgroundColor: accentContainer,
    },
    iconBoxMuted: {
      backgroundColor: surfaceMuted,
    },
    categoryTitle: {
      color: colors.text,
    },
    countText: {
      color: colors.textMuted,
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
  gridContent: {
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingBottom: 28,
    gap: GRID_GAP,
    flexGrow: 1,
  },
  gridRow: {
    direction: 'rtl',
    gap: GRID_GAP,
    justifyContent: 'flex-start',
  },
  categoryCard: {
    direction: 'rtl',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    justifyContent: 'space-between',
    gap: 16,
    minHeight: 138,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  categoryTextGroup: {
    gap: 4,
    alignSelf: 'stretch',
  },
  categoryTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 17,
    lineHeight: 24,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  countText: {
    ...typography.bodyTabular,
    textAlign: 'right',
    writingDirection: 'rtl',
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
