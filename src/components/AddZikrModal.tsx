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
import { CaretDown, CaretUp, Check, X } from 'phosphor-react-native';
import type { NewZikrInput } from '../db/database';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';

export const DEFAULT_ZIKR_CATEGORIES = [
  'أذكار الصباح',
  'أذكار المساء',
  'أذكار النوم',
  'أذكار بعد الصلاة',
  'أذكار الاستيقاظ',
  'الاستغفار والتسبيح',
  'أدعية',
] as const;

export interface AddZikrModalProps {
  visible: boolean;
  categories?: string[];
  onClose: () => void;
  onSave: (input: NewZikrInput) => void;
}

const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_SURFACE_MUTED = '#F4F0E8';
const PALETTE_ON_SURFACE_SECONDARY = '#484741';

export function AddZikrModal({
  visible,
  categories,
  onClose,
  onSave,
}: AddZikrModalProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );

  const categoryOptions = useMemo(() => {
    const merged: string[] = [];
    const seen = new Set<string>();
    const addUnique = (cat: string) => {
      const trimmed = cat.trim();
      if (trimmed.length > 0 && !seen.has(trimmed)) {
        seen.add(trimmed);
        merged.push(trimmed);
      }
    };

    for (const cat of DEFAULT_ZIKR_CATEGORIES) {
      addUnique(cat);
    }
    if (categories) {
      for (const cat of categories) {
        addUnique(cat);
      }
    }
    return merged;
  }, [categories]);

  const defaultCategory = categoryOptions[0] ?? 'أذكار الصباح';

  const [name, setName] = useState<string>('');
  const [content, setContent] = useState<string>('');
  const [source, setSource] = useState<string>('');
  const [selectedCategory, setSelectedCategory] =
    useState<string>(defaultCategory);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState<boolean>(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [contentError, setContentError] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setName('');
    setContent('');
    setSource('');
    setSelectedCategory(defaultCategory);
    setCategoryMenuOpen(false);
    setNameError(null);
    setContentError(null);
  }, [defaultCategory]);

  useEffect(() => {
    if (visible) {
      resetForm();
    }
  }, [visible, resetForm]);

  const handleClose = useCallback(() => {
    resetForm();
    onClose();
  }, [onClose, resetForm]);

  const handleSelectCategory = useCallback((cat: string) => {
    setSelectedCategory(cat);
    setCategoryMenuOpen(false);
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

    if (hasError) {
      return;
    }

    onSave({
      title: trimmedName,
      text: trimmedContent,
      virtue: source.trim().length > 0 ? source.trim() : null,
      category: selectedCategory,
      count: 1,
    });
    resetForm();
  }, [content, name, onSave, resetForm, selectedCategory, source]);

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

                {/* Optional Source Field */}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                    {'المصدر '}
                    <Text
                      style={[styles.optionalLabel, colorStyles.optionalLabel]}
                    >
                      (اختياري)
                    </Text>
                  </Text>
                  <TextInput
                    value={source}
                    onChangeText={setSource}
                    placeholder="مثال: رواه البخاري"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.textInput, colorStyles.input]}
                    textAlign="right"
                    returnKeyType="done"
                    accessibilityLabel="المصدر (اختياري)"
                  />
                </View>

                {/* Category Selector */}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                    القسم
                  </Text>
                  <TouchableOpacity
                    onPress={() => setCategoryMenuOpen((prev) => !prev)}
                    activeOpacity={0.8}
                    style={[
                      styles.selectTrigger,
                      colorStyles.input,
                      categoryMenuOpen ? colorStyles.inputFocused : null,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`القسم: ${selectedCategory}`}
                  >
                    <Text
                      style={[
                        styles.selectValueText,
                        colorStyles.selectValueText,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedCategory}
                    </Text>
                    {categoryMenuOpen ? (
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

                  {categoryMenuOpen ? (
                    <View
                      style={[styles.categoryMenu, colorStyles.categoryMenu]}
                    >
                      {categoryOptions.map((cat, index) => {
                        const isSelected = cat === selectedCategory;
                        const isLast = index === categoryOptions.length - 1;
                        return (
                          <TouchableOpacity
                            key={cat}
                            onPress={() => handleSelectCategory(cat)}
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
                            <Text
                              style={[
                                styles.categoryOptionText,
                                colorStyles.categoryOptionText,
                                isSelected &&
                                  colorStyles.categoryOptionTextSelected,
                              ]}
                            >
                              {cat}
                            </Text>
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
                    </View>
                  ) : null}
                </View>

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
    gap: 4,
  },
  fieldLabel: {
    ...typography.labelMd,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  optionalLabel: {
    ...typography.bodyMd,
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
  selectTrigger: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  selectValueText: {
    flex: 1,
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  categoryMenu: {
    marginTop: 4,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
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
