import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CaretDown,
  CaretUp,
  Check,
  Minus,
  Plus,
  X,
} from 'phosphor-react-native';
import type { CategoryRow, NewZikrInput } from '../db/database';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

export interface AddZikrModalProps {
  visible: boolean;
  categories?: CategoryRow[];
  onClose: () => void;
  onSave: (input: NewZikrInput) => void;
}

const COUNT_PRESETS = [1, 3, 7, 33, 100] as const;

const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_ACCENT_CONTAINER = '#FFEFCE';
const PALETTE_ON_ACCENT_CONTAINER = '#3D2E00';
const PALETTE_SURFACE_MUTED = '#F4F0E8';
const PALETTE_ON_SURFACE_SECONDARY = '#484741';

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

function normalizeArabicText(value: string): string {
  return value
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function AddZikrModal({
  visible,
  categories = [],
  onClose,
  onSave,
}: AddZikrModalProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );

  const [name, setName] = useState<string>('');
  const [content, setContent] = useState<string>('');
  const [categoryInput, setCategoryInput] = useState<string>('');
  const [suggestionsOpen, setSuggestionsOpen] = useState<boolean>(false);
  const [newCategoryIsDaily, setNewCategoryIsDaily] = useState<number | null>(
    null
  );
  const [countInput, setCountInput] = useState<string>('1');

  const [nameError, setNameError] = useState<string | null>(null);
  const [contentError, setContentError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [dailyChoiceError, setDailyChoiceError] = useState<string | null>(null);
  const [countError, setCountError] = useState<string | null>(null);

  const trimmedCategory = categoryInput.trim();
  const normalizedCategoryInput = useMemo(
    () => normalizeArabicText(trimmedCategory),
    [trimmedCategory]
  );

  const matchedCategory = useMemo(() => {
    if (normalizedCategoryInput.length === 0) {
      return null;
    }
    return (
      categories.find(
        (cat) => normalizeArabicText(cat.name) === normalizedCategoryInput
      ) ?? null
    );
  }, [categories, normalizedCategoryInput]);

  const filteredSuggestions = useMemo(() => {
    if (normalizedCategoryInput.length === 0) {
      return categories;
    }
    return categories.filter((cat) =>
      normalizeArabicText(cat.name).includes(normalizedCategoryInput)
    );
  }, [categories, normalizedCategoryInput]);

  const isNewCategory =
    trimmedCategory.length > 0 && matchedCategory === null;

  const effectiveIsDaily = matchedCategory
    ? matchedCategory.is_daily === 1
    : isNewCategory && newCategoryIsDaily === 1;

  const parsedCount = useMemo(() => {
    const num = Number.parseInt(countInput, 10);
    return Number.isFinite(num) ? num : 0;
  }, [countInput]);

  const resetForm = useCallback(() => {
    setName('');
    setContent('');
    setCategoryInput('');
    setSuggestionsOpen(false);
    setNewCategoryIsDaily(null);
    setCountInput('1');
    setNameError(null);
    setContentError(null);
    setCategoryError(null);
    setDailyChoiceError(null);
    setCountError(null);
  }, []);

  useEffect(() => {
    if (visible) {
      resetForm();
    }
  }, [visible, resetForm]);

  const handleClose = useCallback(() => {
    resetForm();
    onClose();
  }, [onClose, resetForm]);

  const handleSelectSuggestion = useCallback((cat: CategoryRow) => {
    setCategoryInput(cat.name);
    setSuggestionsOpen(false);
    setCategoryError(null);
    setDailyChoiceError(null);
    setNewCategoryIsDaily(null);
  }, []);

  const handleStepCount = useCallback((delta: number) => {
    setCountInput((prev) => {
      const current = Number.parseInt(prev, 10);
      const base = Number.isFinite(current) && current > 0 ? current : 1;
      const next = Math.max(1, base + delta);
      return String(next);
    });
    setCountError(null);
  }, []);

  const handleSelectPresetCount = useCallback((preset: number) => {
    setCountInput(String(preset));
    setCountError(null);
  }, []);

  const handleSubmit = useCallback(() => {
    const trimmedName = name.trim();
    const trimmedContent = content.trim();
    let hasError = false;

    if (trimmedName.length === 0) {
      setNameError('يرجى إدخال اسم الذكر');
      hasError = true;
    } else {
      setNameError(null);
    }

    if (trimmedContent.length === 0) {
      setContentError('يرجى إدخال نص الذكر');
      hasError = true;
    } else {
      setContentError(null);
    }

    if (trimmedCategory.length === 0) {
      setCategoryError('يرجى إدخال اسم القسم أو اختياره');
      hasError = true;
    } else {
      setCategoryError(null);
    }

    if (isNewCategory && newCategoryIsDaily === null) {
      setDailyChoiceError('يرجى تحديد نوع القسم (يومي أم عام)');
      hasError = true;
    } else {
      setDailyChoiceError(null);
    }

    let finalCount = 1;
    if (effectiveIsDaily) {
      if (!Number.isInteger(parsedCount) || parsedCount < 1) {
        setCountError('يرجى إدخال عدد صحيح أكبر من ٠');
        hasError = true;
      } else {
        setCountError(null);
        finalCount = parsedCount;
      }
    } else {
      setCountError(null);
    }

    if (hasError) {
      return;
    }

    onSave({
      title: trimmedName,
      text: trimmedContent,
      category: matchedCategory ? matchedCategory.name : trimmedCategory,
      count: finalCount,
      is_daily: matchedCategory
        ? matchedCategory.is_daily
        : (newCategoryIsDaily ?? 0),
    });
    resetForm();
  }, [
    content,
    effectiveIsDaily,
    isNewCategory,
    matchedCategory,
    name,
    newCategoryIsDaily,
    onSave,
    parsedCount,
    resetForm,
    trimmedCategory,
  ]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.keyboardAvoiding}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={[styles.backdrop, colorStyles.backdrop]}
          onPress={handleClose}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <Pressable
              style={[styles.modalCard, colorStyles.modalCard]}
              onPress={() => undefined}
            >
              {/* Modal Header */}
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, colorStyles.modalTitle]}>
                  إضافة ذكر جديد
                </Text>
                <TouchableOpacity
                  onPress={handleClose}
                  activeOpacity={0.75}
                  style={[styles.closeButton, colorStyles.closeButton]}
                  accessibilityRole="button"
                  accessibilityLabel="إغلاق النافذة"
                >
                  <X
                    size={18}
                    weight="bold"
                    color={
                      isDark ? colors.textMuted : PALETTE_ON_SURFACE_SECONDARY
                    }
                  />
                </TouchableOpacity>
              </View>

              {/* Form Fields */}
              <View style={styles.form}>
                {/* Name Field */}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                    الاسم
                  </Text>
                  <TextInput
                    value={name}
                    onChangeText={(val) => {
                      setName(val);
                      if (nameError && val.trim().length > 0) {
                        setNameError(null);
                      }
                    }}
                    placeholder="مثال: سيد الاستغفار"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.textInput,
                      colorStyles.input,
                      nameError ? colorStyles.inputError : null,
                    ]}
                    textAlign="right"
                    returnKeyType="next"
                    accessibilityLabel="الاسم"
                  />
                  {nameError ? (
                    <Text style={[styles.errorText, colorStyles.errorText]}>
                      {nameError}
                    </Text>
                  ) : null}
                </View>

                {/* Content Field */}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                    نص الذكر
                  </Text>
                  <TextInput
                    value={content}
                    onChangeText={(val) => {
                      setContent(val);
                      if (contentError && val.trim().length > 0) {
                        setContentError(null);
                      }
                    }}
                    placeholder="اكتب نص الذكر أو الدعاء..."
                    placeholderTextColor={colors.textMuted}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    style={[
                      styles.textInput,
                      styles.textArea,
                      colorStyles.input,
                      contentError ? colorStyles.inputError : null,
                    ]}
                    textAlign="right"
                    accessibilityLabel="نص الذكر"
                  />
                  {contentError ? (
                    <Text style={[styles.errorText, colorStyles.errorText]}>
                      {contentError}
                    </Text>
                  ) : null}
                </View>

                {/* Category Autocomplete */}
                <View style={styles.fieldGroup}>
                  <View style={styles.fieldLabelRow}>
                    <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                      القسم
                    </Text>
                    {matchedCategory ? (
                      <View
                        style={[
                          styles.statusPill,
                          colorStyles.existingCategoryPill,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            colorStyles.existingCategoryPillText,
                          ]}
                        >
                          {matchedCategory.is_daily === 1
                            ? 'قسم يومي'
                            : 'قسم عام'}
                        </Text>
                      </View>
                    ) : isNewCategory ? (
                      <View
                        style={[styles.statusPill, colorStyles.newCategoryPill]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            colorStyles.newCategoryPillText,
                          ]}
                        >
                          قسم جديد
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.autocompleteBox,
                      colorStyles.input,
                      suggestionsOpen ? colorStyles.inputFocused : null,
                      categoryError ? colorStyles.inputError : null,
                    ]}
                  >
                    <TextInput
                      value={categoryInput}
                      onChangeText={(val) => {
                        setCategoryInput(val);
                        setSuggestionsOpen(true);
                        if (categoryError && val.trim().length > 0) {
                          setCategoryError(null);
                        }
                      }}
                      onFocus={() => setSuggestionsOpen(true)}
                      placeholder="اكتب اسم القسم أو اختر من القائمة..."
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.autocompleteInput,
                        colorStyles.selectValueText,
                      ]}
                      textAlign="right"
                      accessibilityLabel="القسم"
                    />
                    <TouchableOpacity
                      onPress={() => setSuggestionsOpen((prev) => !prev)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="عرض أو إخفاء قائمة الأقسام"
                    >
                      {suggestionsOpen ? (
                        <CaretUp
                          size={18}
                          weight="bold"
                          color={colors.textMuted}
                        />
                      ) : (
                        <CaretDown
                          size={18}
                          weight="bold"
                          color={colors.textMuted}
                        />
                      )}
                    </TouchableOpacity>
                  </View>

                  {categoryError ? (
                    <Text style={[styles.errorText, colorStyles.errorText]}>
                      {categoryError}
                    </Text>
                  ) : null}

                  {suggestionsOpen && filteredSuggestions.length > 0 ? (
                    <View
                      style={[styles.categoryMenu, colorStyles.categoryMenu]}
                    >
                      <ScrollView
                        style={styles.suggestionsScroll}
                        nestedScrollEnabled
                        keyboardShouldPersistTaps="handled"
                      >
                        {filteredSuggestions.map((cat, index) => {
                          const isSelected =
                            matchedCategory?.category_id === cat.category_id;
                          const isLast =
                            index === filteredSuggestions.length - 1;
                          return (
                            <TouchableOpacity
                              key={cat.category_id}
                              onPress={() => handleSelectSuggestion(cat)}
                              activeOpacity={0.75}
                              style={[
                                styles.categoryOption,
                                !isLast && [
                                  styles.categoryOptionBorder,
                                  colorStyles.categoryOptionBorder,
                                ],
                                isSelected && colorStyles.categoryOptionSelected,
                              ]}
                              accessibilityRole="button"
                              accessibilityState={{ selected: isSelected }}
                            >
                              <View style={styles.suggestionLabelGroup}>
                                <Text
                                  style={[
                                    styles.categoryOptionText,
                                    colorStyles.categoryOptionText,
                                    isSelected &&
                                      colorStyles.categoryOptionTextSelected,
                                  ]}
                                >
                                  {cat.name}
                                </Text>
                                <Text
                                  style={[
                                    styles.suggestionMetaText,
                                    colorStyles.optionalLabel,
                                  ]}
                                >
                                  {cat.is_daily === 1 ? 'يومي' : 'عام'}
                                </Text>
                              </View>
                              {isSelected ? (
                                <Check
                                  size={16}
                                  weight="bold"
                                  color={
                                    isDark ? colors.primaryLight : colors.primary
                                  }
                                />
                              ) : null}
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </View>
                  ) : null}
                </View>

                {/* New Category: Daily vs General selection */}
                {isNewCategory ? (
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                      نوع القسم الجديد
                    </Text>
                    <View style={styles.dailyOptionsRow}>
                      <TouchableOpacity
                        onPress={() => {
                          setNewCategoryIsDaily(1);
                          setDailyChoiceError(null);
                        }}
                        activeOpacity={0.8}
                        style={[
                          styles.dailyOptionPill,
                          colorStyles.choicePill,
                          newCategoryIsDaily === 1 &&
                            colorStyles.choicePillSelected,
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: newCategoryIsDaily === 1,
                        }}
                      >
                        <Text
                          style={[
                            styles.dailyOptionTitle,
                            colorStyles.choiceTitle,
                            newCategoryIsDaily === 1 &&
                              colorStyles.choiceTitleSelected,
                          ]}
                        >
                          يومي
                        </Text>
                        <Text
                          style={[
                            styles.dailyOptionSubtitle,
                            colorStyles.optionalLabel,
                          ]}
                        >
                          يتجدد كل يوم
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => {
                          setNewCategoryIsDaily(0);
                          setDailyChoiceError(null);
                          setCountError(null);
                        }}
                        activeOpacity={0.8}
                        style={[
                          styles.dailyOptionPill,
                          colorStyles.choicePill,
                          newCategoryIsDaily === 0 &&
                            colorStyles.choicePillSelected,
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: newCategoryIsDaily === 0,
                        }}
                      >
                        <Text
                          style={[
                            styles.dailyOptionTitle,
                            colorStyles.choiceTitle,
                            newCategoryIsDaily === 0 &&
                              colorStyles.choiceTitleSelected,
                          ]}
                        >
                          عام
                        </Text>
                        <Text
                          style={[
                            styles.dailyOptionSubtitle,
                            colorStyles.optionalLabel,
                          ]}
                        >
                          تقدم دائم
                        </Text>
                      </TouchableOpacity>
                    </View>
                    {dailyChoiceError ? (
                      <Text style={[styles.errorText, colorStyles.errorText]}>
                        {dailyChoiceError}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                {/* Count selector when category is daily */}
                {effectiveIsDaily ? (
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                      العدد المطلوب يومياً
                    </Text>

                    <View style={styles.countStepperRow}>
                      <TouchableOpacity
                        onPress={() => handleStepCount(-1)}
                        activeOpacity={0.8}
                        style={[styles.stepperButton, colorStyles.choicePill]}
                        accessibilityRole="button"
                        accessibilityLabel="إنقاص العدد"
                      >
                        <Minus size={18} weight="bold" color={colors.text} />
                      </TouchableOpacity>

                      <TextInput
                        value={countInput}
                        onChangeText={(val) => {
                          const digitsOnly = val.replace(/[^0-9]/g, '');
                          setCountInput(digitsOnly);
                          setCountError(null);
                        }}
                        keyboardType="number-pad"
                        placeholder="1"
                        placeholderTextColor={colors.textMuted}
                        style={[
                          styles.countInput,
                          colorStyles.input,
                          countError ? colorStyles.inputError : null,
                        ]}
                        textAlign="center"
                        accessibilityLabel="العدد المطلوب يومياً"
                      />

                      <TouchableOpacity
                        onPress={() => handleStepCount(1)}
                        activeOpacity={0.8}
                        style={[styles.stepperButton, colorStyles.choicePill]}
                        accessibilityRole="button"
                        accessibilityLabel="زيادة العدد"
                      >
                        <Plus size={18} weight="bold" color={colors.text} />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.presetsRow}>
                      {COUNT_PRESETS.map((preset) => {
                        const isSelected = parsedCount === preset;
                        return (
                          <TouchableOpacity
                            key={preset}
                            onPress={() => handleSelectPresetCount(preset)}
                            activeOpacity={0.8}
                            style={[
                              styles.presetChip,
                              colorStyles.choicePill,
                              isSelected && colorStyles.choicePillSelected,
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected }}
                          >
                            <Text
                              style={[
                                styles.presetChipText,
                                colorStyles.choiceTitle,
                                isSelected && colorStyles.choiceTitleSelected,
                              ]}
                            >
                              {toArabicDigits(preset)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {countError ? (
                      <Text style={[styles.errorText, colorStyles.errorText]}>
                        {countError}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                {/* Action Buttons */}
                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    onPress={handleSubmit}
                    activeOpacity={0.85}
                    style={[styles.saveButton, colorStyles.saveButton]}
                    accessibilityRole="button"
                    accessibilityLabel="حفظ الذكر"
                  >
                    <Text
                      style={[styles.saveButtonText, colorStyles.saveButtonText]}
                    >
                      حفظ الذكر
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleClose}
                    activeOpacity={0.8}
                    style={[styles.cancelButton, colorStyles.cancelButton]}
                    accessibilityRole="button"
                    accessibilityLabel="إلغاء"
                  >
                    <Text
                      style={[
                        styles.cancelButtonText,
                        colorStyles.cancelButtonText,
                      ]}
                    >
                      إلغاء
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Pressable>
          </ScrollView>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default AddZikrModal;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;
  const surfaceMuted = isDark ? '#1A2B23' : PALETTE_SURFACE_MUTED;
  const onSurfaceSecondary = isDark
    ? colors.textMuted
    : PALETTE_ON_SURFACE_SECONDARY;
  const primaryContainer = isDark ? '#172C22' : PALETTE_PRIMARY_CONTAINER;
  const accentContainer = isDark ? '#2B2313' : PALETTE_ACCENT_CONTAINER;
  const onAccentContainer = isDark ? colors.gold : PALETTE_ON_ACCENT_CONTAINER;

  return StyleSheet.create({
    backdrop: {
      backgroundColor: isDark ? 'rgba(0, 0, 0, 0.6)' : 'rgba(28, 28, 23, 0.4)',
    },
    modalCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    modalTitle: {
      color: colors.text,
    },
    closeButton: {
      backgroundColor: surfaceMuted,
    },
    fieldLabel: {
      color: colors.text,
    },
    optionalLabel: {
      color: colors.textMuted,
    },
    input: {
      backgroundColor: colors.background,
      borderColor: colors.border,
      color: colors.text,
    },
    inputFocused: {
      borderColor: accentPrimary,
    },
    inputError: {
      borderColor: colors.danger,
    },
    errorText: {
      color: colors.danger,
    },
    selectValueText: {
      color: colors.text,
    },
    existingCategoryPill: {
      backgroundColor: primaryContainer,
    },
    existingCategoryPillText: {
      color: accentPrimary,
    },
    newCategoryPill: {
      backgroundColor: accentContainer,
    },
    newCategoryPillText: {
      color: onAccentContainer,
    },
    categoryMenu: {
      backgroundColor: colors.background,
      borderColor: colors.border,
    },
    categoryOptionBorder: {
      borderBottomColor: colors.border,
    },
    categoryOptionSelected: {
      backgroundColor: primaryContainer,
    },
    categoryOptionText: {
      color: colors.text,
    },
    categoryOptionTextSelected: {
      color: accentPrimary,
    },
    choicePill: {
      backgroundColor: colors.background,
      borderColor: colors.border,
    },
    choicePillSelected: {
      backgroundColor: primaryContainer,
      borderColor: accentPrimary,
    },
    choiceTitle: {
      color: colors.text,
    },
    choiceTitleSelected: {
      color: accentPrimary,
    },
    saveButton: {
      backgroundColor: colors.primary,
    },
    saveButtonText: {
      color: '#FFFFFF',
    },
    cancelButton: {
      backgroundColor: surfaceMuted,
    },
    cancelButtonText: {
      color: onSurfaceSecondary,
    },
  });
}

const styles = StyleSheet.create({
  keyboardAvoiding: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 384,
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 16,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 32,
    elevation: 8,
  },
  modalHeader: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalTitle: {
    ...typography.headlineMd,
    textAlign: 'right',
    writingDirection: 'rtl',
    flex: 1,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: {
    gap: 12,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabelRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fieldLabel: {
    ...typography.labelMd,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  statusPillText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 11,
    writingDirection: 'rtl',
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 15,
    lineHeight: 22,
    writingDirection: 'rtl',
  },
  textArea: {
    minHeight: 84,
  },
  errorText: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  autocompleteBox: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  autocompleteInput: {
    flex: 1,
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 15,
    lineHeight: 22,
    paddingVertical: 2,
    writingDirection: 'rtl',
  },
  categoryMenu: {
    marginTop: 2,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  suggestionsScroll: {
    maxHeight: 168,
  },
  categoryOption: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  suggestionLabelGroup: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  categoryOptionBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  categoryOptionText: {
    fontFamily: fontFamilies.tajawalMedium,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  suggestionMetaText: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 11,
    writingDirection: 'rtl',
  },
  dailyOptionsRow: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 8,
  },
  dailyOptionPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 2,
  },
  dailyOptionTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 14,
    writingDirection: 'rtl',
  },
  dailyOptionSubtitle: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 11,
    writingDirection: 'rtl',
  },
  countStepperRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countInput: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontFamily: fontFamilies.cairoBold,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  presetsRow: {
    direction: 'rtl',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    minWidth: 48,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  actionsRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
  },
  saveButton: {
    flex: 1,
    borderRadius: 9999,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    ...typography.labelMd,
    writingDirection: 'rtl',
  },
  cancelButton: {
    borderRadius: 9999,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    ...typography.labelMd,
    writingDirection: 'rtl',
  },
});
