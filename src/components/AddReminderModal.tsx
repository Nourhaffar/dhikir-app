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
import { CaretDown, CaretUp, Check, Clock, X } from 'phosphor-react-native';
import { db } from '../db/database';
import type {
  NewReminderInput,
  ReminderFrequency,
  ReminderSound,
  ReminderTriggerType,
} from '../store/useReminders';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

export interface ZikrOption {
  azkar_id: number;
  label: string;
}

export interface AddReminderModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (input: NewReminderInput) => void;
}

type OpenMenuType =
  | 'zikr'
  | 'triggerType'
  | 'time'
  | 'frequency'
  | 'address'
  | 'sound'
  | null;

const FALLBACK_ZIKR_OPTIONS: ZikrOption[] = [
  { azkar_id: 1, label: 'أستغفر الله العظيم وأتوب إليه' },
  { azkar_id: 2, label: 'سبحان الله وبحمده، سبحان الله العظيم' },
  { azkar_id: 3, label: 'اللهم صلِّ وسلم على نبينا محمد ﷺ' },
  { azkar_id: 4, label: 'أصبحنا وأصبح الملك لله، والحمد لله' },
  { azkar_id: 5, label: 'لا إله إلا أنت سبحانك إني كنت من الظالمين' },
];

const TRIGGER_TYPE_OPTIONS: ReadonlyArray<{
  value: ReminderTriggerType;
  label: string;
}> = [
  { value: 'time', label: 'حسب الوقت' },
  { value: 'address', label: 'حسب العنوان' },
];

const FREQUENCY_OPTIONS: ReadonlyArray<{
  value: ReminderFrequency;
  label: string;
}> = [
  { value: 'daily', label: 'يومياً' },
  { value: 'hourly', label: 'كل ساعة' },
  { value: '3hours', label: 'كل ٣ ساعات' },
  { value: 'friday', label: 'كل جمعة' },
];

const ADDRESS_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'mosque', label: 'المسجد القريب' },
  { value: 'home', label: 'المنزل' },
  { value: 'work', label: 'مكان العمل' },
  { value: 'haram', label: 'المسجد الحرام' },
];

const SOUND_OPTIONS: ReadonlyArray<{ value: ReminderSound; label: string }> = [
  { value: 'fajr', label: 'ندى الفجر (نغمة هادئة)' },
  { value: 'takbir', label: 'تكبير لطيف' },
  { value: 'silent', label: 'صامت مع اهتزاز' },
];

const TIME_PRESETS = ['05:30', '09:00', '12:30', '16:30', '17:00', '20:00'];

const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_SURFACE_MUTED = '#F4F0E8';
const PALETTE_ON_SURFACE_SECONDARY = '#484741';

function parseTimeParts(timeStr: string): { hour: number; minute: number } {
  const [hRaw, mRaw] = timeStr.split(':');
  const hour = Number(hRaw);
  const minute = Number(mRaw);
  return {
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 12,
    minute: Number.isInteger(minute) && minute >= 0 && minute <= 59 ? minute : 30,
  };
}

function formatTimeParts(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function formatZikrCountBadge(count: number): string {
  const ar = toArabicDigits(count);
  if (count >= 11) return `${ar} ذكراً`;
  if (count >= 3) return `${ar} أذكار`;
  if (count === 2) return 'ذكران';
  return `${ar} ذكر`;
}

export function AddReminderModal({
  visible,
  onClose,
  onSave,
}: AddReminderModalProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );

  const zikrOptions = useMemo<ZikrOption[]>(() => {
    try {
      const rows = db.getAllSync<{
        azkar_id: number;
        name: string | null;
        content: string;
      }>(
        'SELECT a.azkar_id, a.name, d.content FROM azkar a JOIN azkar_description d ON a.azkar_id = d.azkar_id WHERE d.language = 0 ORDER BY a.azkar_id ASC LIMIT 12'
      );
      if (rows.length > 0) {
        return rows.map((row) => ({
          azkar_id: row.azkar_id,
          label: row.content.length > 70 ? (row.name ?? row.content) : row.content,
        }));
      }
    } catch {
      // Fallback to built-in options if DB query is unavailable
    }
    return FALLBACK_ZIKR_OPTIONS;
  }, []);

  const defaultZikr = zikrOptions[0] ?? FALLBACK_ZIKR_OPTIONS[0];

  const [title, setTitle] = useState<string>('');
  const [selectedZikr, setSelectedZikr] = useState<ZikrOption>(defaultZikr);
  const [triggerType, setTriggerType] = useState<ReminderTriggerType>('time');
  const [time, setTime] = useState<string>('12:30');
  const [frequency, setFrequency] = useState<ReminderFrequency>('daily');
  const [address, setAddress] = useState<string>(ADDRESS_OPTIONS[0].label);
  const [sound, setSound] = useState<ReminderSound>('fajr');
  const [openMenu, setOpenMenu] = useState<OpenMenuType>(null);
  const [titleError, setTitleError] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setTitle('');
    setSelectedZikr(defaultZikr);
    setTriggerType('time');
    setTime('12:30');
    setFrequency('daily');
    setAddress(ADDRESS_OPTIONS[0].label);
    setSound('fajr');
    setOpenMenu(null);
    setTitleError(null);
  }, [defaultZikr]);

  useEffect(() => {
    if (visible) {
      resetForm();
    }
  }, [visible, resetForm]);

  const handleClose = useCallback(() => {
    resetForm();
    onClose();
  }, [onClose, resetForm]);

  const toggleMenu = useCallback((menu: Exclude<OpenMenuType, null>) => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  }, []);

  const handleStepMinutes = useCallback((deltaMinutes: number) => {
    setTime((prev) => {
      const { hour, minute } = parseTimeParts(prev);
      const total = (hour * 60 + minute + deltaMinutes + 1440) % 1440;
      return formatTimeParts(Math.floor(total / 60), total % 60);
    });
  }, []);

  const handleSubmit = useCallback(() => {
    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) {
      setTitleError('يرجى إدخال عنوان التذكير');
      return;
    }

    onSave({
      title: trimmedTitle,
      zikr_id: selectedZikr.azkar_id,
      zikr_text: selectedZikr.label,
      trigger_type: triggerType,
      time,
      frequency,
      address: triggerType === 'address' ? address : null,
      sound,
    });
    resetForm();
  }, [
    address,
    frequency,
    onSave,
    resetForm,
    selectedZikr,
    sound,
    time,
    title,
    triggerType,
  ]);

  const triggerTypeLabel =
    TRIGGER_TYPE_OPTIONS.find((item) => item.value === triggerType)?.label ??
    'حسب الوقت';
  const frequencyLabel =
    FREQUENCY_OPTIONS.find((item) => item.value === frequency)?.label ?? 'يومياً';
  const soundLabel =
    SOUND_OPTIONS.find((item) => item.value === sound)?.label ??
    'ندى الفجر (نغمة هادئة)';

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
                  إضافة تذكير جديد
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
                {/* Reminder Title */}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                    عنوان التذكير
                  </Text>
                  <TextInput
                    value={title}
                    onChangeText={(val) => {
                      setTitle(val);
                      if (titleError && val.trim().length > 0) {
                        setTitleError(null);
                      }
                    }}
                    placeholder="مثال: أذكار بعد الصلاة"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.textInput,
                      colorStyles.input,
                      titleError ? colorStyles.inputError : null,
                    ]}
                    textAlign="right"
                    returnKeyType="done"
                    accessibilityLabel="عنوان التذكير"
                  />
                  {titleError ? (
                    <Text style={[styles.errorText, colorStyles.errorText]}>
                      {titleError}
                    </Text>
                  ) : null}
                </View>

                {/* Zikr Selector */}
                <View style={styles.fieldGroup}>
                  <View style={styles.fieldLabelRow}>
                    <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                      اختر الذكر
                    </Text>
                    <Text
                      style={[styles.countBadgeText, colorStyles.countBadgeText]}
                    >
                      {formatZikrCountBadge(zikrOptions.length)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => toggleMenu('zikr')}
                    activeOpacity={0.8}
                    style={[
                      styles.selectTrigger,
                      colorStyles.input,
                      openMenu === 'zikr' ? colorStyles.inputFocused : null,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`اختر الذكر: ${selectedZikr.label}`}
                  >
                    <Text
                      style={[
                        styles.selectValueText,
                        colorStyles.selectValueText,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedZikr.label}
                    </Text>
                    {openMenu === 'zikr' ? (
                      <CaretUp size={18} weight="bold" color={colors.textMuted} />
                    ) : (
                      <CaretDown
                        size={18}
                        weight="bold"
                        color={colors.textMuted}
                      />
                    )}
                  </TouchableOpacity>

                  {openMenu === 'zikr' ? (
                    <ScrollView
                      nestedScrollEnabled
                      style={[
                        styles.dropdownMenu,
                        styles.zikrDropdownMenu,
                        colorStyles.dropdownMenu,
                      ]}
                    >
                      {zikrOptions.map((item, index) => {
                        const isSelected = item.azkar_id === selectedZikr.azkar_id;
                        const isLast = index === zikrOptions.length - 1;
                        return (
                          <TouchableOpacity
                            key={`${item.azkar_id}-${index}`}
                            onPress={() => {
                              setSelectedZikr(item);
                              setOpenMenu(null);
                            }}
                            activeOpacity={0.75}
                            style={[
                              styles.dropdownOption,
                              !isLast && [
                                styles.dropdownOptionBorder,
                                colorStyles.dropdownOptionBorder,
                              ],
                              isSelected && colorStyles.dropdownOptionSelected,
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected }}
                          >
                            <Text
                              style={[
                                styles.dropdownOptionText,
                                colorStyles.dropdownOptionText,
                                isSelected &&
                                  colorStyles.dropdownOptionTextSelected,
                              ]}
                              numberOfLines={2}
                            >
                              {item.label}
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
                    </ScrollView>
                  ) : null}
                </View>

                {/* Trigger Type Selector */}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                    نوع التذكير
                  </Text>
                  <TouchableOpacity
                    onPress={() => toggleMenu('triggerType')}
                    activeOpacity={0.8}
                    style={[
                      styles.selectTrigger,
                      colorStyles.input,
                      openMenu === 'triggerType'
                        ? colorStyles.inputFocused
                        : null,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`نوع التذكير: ${triggerTypeLabel}`}
                  >
                    <Text
                      style={[
                        styles.selectValueText,
                        colorStyles.selectValueText,
                      ]}
                    >
                      {triggerTypeLabel}
                    </Text>
                    {openMenu === 'triggerType' ? (
                      <CaretUp size={18} weight="bold" color={colors.textMuted} />
                    ) : (
                      <CaretDown
                        size={18}
                        weight="bold"
                        color={colors.textMuted}
                      />
                    )}
                  </TouchableOpacity>

                  {openMenu === 'triggerType' ? (
                    <View
                      style={[styles.dropdownMenu, colorStyles.dropdownMenu]}
                    >
                      {TRIGGER_TYPE_OPTIONS.map((opt, index) => {
                        const isSelected = opt.value === triggerType;
                        const isLast =
                          index === TRIGGER_TYPE_OPTIONS.length - 1;
                        return (
                          <TouchableOpacity
                            key={opt.value}
                            onPress={() => {
                              setTriggerType(opt.value);
                              setOpenMenu(null);
                            }}
                            activeOpacity={0.75}
                            style={[
                              styles.dropdownOption,
                              !isLast && [
                                styles.dropdownOptionBorder,
                                colorStyles.dropdownOptionBorder,
                              ],
                              isSelected && colorStyles.dropdownOptionSelected,
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected }}
                          >
                            <Text
                              style={[
                                styles.dropdownOptionText,
                                colorStyles.dropdownOptionText,
                                isSelected &&
                                  colorStyles.dropdownOptionTextSelected,
                              ]}
                            >
                              {opt.label}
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

                {/* Conditional Fields: Time + Frequency OR Address */}
                {triggerType === 'time' ? (
                  <View style={styles.fieldGroup}>
                    <View style={styles.twoColRow}>
                      <View style={styles.halfCol}>
                        <Text
                          style={[styles.fieldLabel, colorStyles.fieldLabel]}
                        >
                          الوقت
                        </Text>
                        <TouchableOpacity
                          onPress={() => toggleMenu('time')}
                          activeOpacity={0.8}
                          style={[
                            styles.selectTrigger,
                            colorStyles.input,
                            openMenu === 'time'
                              ? colorStyles.inputFocused
                              : null,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`وقت التذكير: ${time}`}
                        >
                          <Text style={[styles.timeValueText, colorStyles.timeValueText]}>
                            {time}
                          </Text>
                          <Clock
                            size={16}
                            weight="regular"
                            color={colors.textMuted}
                          />
                        </TouchableOpacity>
                      </View>

                      <View style={styles.halfCol}>
                        <Text
                          style={[styles.fieldLabel, colorStyles.fieldLabel]}
                        >
                          التكرار
                        </Text>
                        <TouchableOpacity
                          onPress={() => toggleMenu('frequency')}
                          activeOpacity={0.8}
                          style={[
                            styles.selectTrigger,
                            colorStyles.input,
                            openMenu === 'frequency'
                              ? colorStyles.inputFocused
                              : null,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`التكرار: ${frequencyLabel}`}
                        >
                          <Text
                            style={[
                              styles.selectValueText,
                              colorStyles.selectValueText,
                            ]}
                            numberOfLines={1}
                          >
                            {frequencyLabel}
                          </Text>
                          {openMenu === 'frequency' ? (
                            <CaretUp
                              size={16}
                              weight="bold"
                              color={colors.textMuted}
                            />
                          ) : (
                            <CaretDown
                              size={16}
                              weight="bold"
                              color={colors.textMuted}
                            />
                          )}
                        </TouchableOpacity>
                      </View>
                    </View>

                    {openMenu === 'time' ? (
                      <View
                        style={[
                          styles.timePickerPanel,
                          colorStyles.dropdownMenu,
                        ]}
                      >
                        <View style={styles.stepperRow}>
                          <TouchableOpacity
                            onPress={() => handleStepMinutes(-30)}
                            style={[styles.stepButton, colorStyles.stepButton]}
                            accessibilityRole="button"
                          >
                            <Text
                              style={[
                                styles.stepButtonText,
                                colorStyles.stepButtonText,
                              ]}
                            >
                              - ٣٠ د
                            </Text>
                          </TouchableOpacity>

                          <Text
                            style={[
                              styles.timePreviewText,
                              colorStyles.timeValueText,
                            ]}
                          >
                            {time}
                          </Text>

                          <TouchableOpacity
                            onPress={() => handleStepMinutes(30)}
                            style={[styles.stepButton, colorStyles.stepButton]}
                            accessibilityRole="button"
                          >
                            <Text
                              style={[
                                styles.stepButtonText,
                                colorStyles.stepButtonText,
                              ]}
                            >
                              + ٣٠ د
                            </Text>
                          </TouchableOpacity>
                        </View>

                        <View style={styles.presetsGrid}>
                          {TIME_PRESETS.map((preset) => {
                            const selected = preset === time;
                            return (
                              <TouchableOpacity
                                key={preset}
                                onPress={() => {
                                  setTime(preset);
                                  setOpenMenu(null);
                                }}
                                style={[
                                  styles.presetChip,
                                  colorStyles.presetChip,
                                  selected && colorStyles.presetChipSelected,
                                ]}
                                accessibilityRole="button"
                              >
                                <Text
                                  style={[
                                    styles.presetChipText,
                                    colorStyles.presetChipText,
                                    selected &&
                                      colorStyles.presetChipTextSelected,
                                  ]}
                                >
                                  {preset}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>
                    ) : null}

                    {openMenu === 'frequency' ? (
                      <View
                        style={[styles.dropdownMenu, colorStyles.dropdownMenu]}
                      >
                        {FREQUENCY_OPTIONS.map((opt, index) => {
                          const isSelected = opt.value === frequency;
                          const isLast = index === FREQUENCY_OPTIONS.length - 1;
                          return (
                            <TouchableOpacity
                              key={opt.value}
                              onPress={() => {
                                setFrequency(opt.value);
                                setOpenMenu(null);
                              }}
                              activeOpacity={0.75}
                              style={[
                                styles.dropdownOption,
                                !isLast && [
                                  styles.dropdownOptionBorder,
                                  colorStyles.dropdownOptionBorder,
                                ],
                                isSelected && colorStyles.dropdownOptionSelected,
                              ]}
                              accessibilityRole="button"
                              accessibilityState={{ selected: isSelected }}
                            >
                              <Text
                                style={[
                                  styles.dropdownOptionText,
                                  colorStyles.dropdownOptionText,
                                  isSelected &&
                                    colorStyles.dropdownOptionTextSelected,
                                ]}
                              >
                                {opt.label}
                              </Text>
                              {isSelected ? (
                                <Check
                                  size={16}
                                  weight="bold"
                                  color={
                                    isDark
                                      ? colors.primaryLight
                                      : colors.primary
                                  }
                                />
                              ) : null}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                      العنوان
                    </Text>
                    <TouchableOpacity
                      onPress={() => toggleMenu('address')}
                      activeOpacity={0.8}
                      style={[
                        styles.selectTrigger,
                        colorStyles.input,
                        openMenu === 'address'
                          ? colorStyles.inputFocused
                          : null,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`العنوان: ${address}`}
                    >
                      <Text
                        style={[
                          styles.selectValueText,
                          colorStyles.selectValueText,
                        ]}
                      >
                        {address}
                      </Text>
                      {openMenu === 'address' ? (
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

                    {openMenu === 'address' ? (
                      <View
                        style={[styles.dropdownMenu, colorStyles.dropdownMenu]}
                      >
                        {ADDRESS_OPTIONS.map((opt, index) => {
                          const isSelected = opt.label === address;
                          const isLast = index === ADDRESS_OPTIONS.length - 1;
                          return (
                            <TouchableOpacity
                              key={opt.value}
                              onPress={() => {
                                setAddress(opt.label);
                                setOpenMenu(null);
                              }}
                              activeOpacity={0.75}
                              style={[
                                styles.dropdownOption,
                                !isLast && [
                                  styles.dropdownOptionBorder,
                                  colorStyles.dropdownOptionBorder,
                                ],
                                isSelected && colorStyles.dropdownOptionSelected,
                              ]}
                              accessibilityRole="button"
                              accessibilityState={{ selected: isSelected }}
                            >
                              <Text
                                style={[
                                  styles.dropdownOptionText,
                                  colorStyles.dropdownOptionText,
                                  isSelected &&
                                    colorStyles.dropdownOptionTextSelected,
                                ]}
                              >
                                {opt.label}
                              </Text>
                              {isSelected ? (
                                <Check
                                  size={16}
                                  weight="bold"
                                  color={
                                    isDark
                                      ? colors.primaryLight
                                      : colors.primary
                                  }
                                />
                              ) : null}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                )}

                {/* Sound Selector */}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, colorStyles.fieldLabel]}>
                    صوت الإشعار
                  </Text>
                  <TouchableOpacity
                    onPress={() => toggleMenu('sound')}
                    activeOpacity={0.8}
                    style={[
                      styles.selectTrigger,
                      colorStyles.input,
                      openMenu === 'sound' ? colorStyles.inputFocused : null,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`صوت الإشعار: ${soundLabel}`}
                  >
                    <Text
                      style={[
                        styles.selectValueText,
                        colorStyles.selectValueText,
                      ]}
                      numberOfLines={1}
                    >
                      {soundLabel}
                    </Text>
                    {openMenu === 'sound' ? (
                      <CaretUp size={18} weight="bold" color={colors.textMuted} />
                    ) : (
                      <CaretDown
                        size={18}
                        weight="bold"
                        color={colors.textMuted}
                      />
                    )}
                  </TouchableOpacity>

                  {openMenu === 'sound' ? (
                    <View
                      style={[styles.dropdownMenu, colorStyles.dropdownMenu]}
                    >
                      {SOUND_OPTIONS.map((opt, index) => {
                        const isSelected = opt.value === sound;
                        const isLast = index === SOUND_OPTIONS.length - 1;
                        return (
                          <TouchableOpacity
                            key={opt.value}
                            onPress={() => {
                              setSound(opt.value);
                              setOpenMenu(null);
                            }}
                            activeOpacity={0.75}
                            style={[
                              styles.dropdownOption,
                              !isLast && [
                                styles.dropdownOptionBorder,
                                colorStyles.dropdownOptionBorder,
                              ],
                              isSelected && colorStyles.dropdownOptionSelected,
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected }}
                          >
                            <Text
                              style={[
                                styles.dropdownOptionText,
                                colorStyles.dropdownOptionText,
                                isSelected &&
                                  colorStyles.dropdownOptionTextSelected,
                              ]}
                            >
                              {opt.label}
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
                    accessibilityLabel="حفظ التذكير"
                  >
                    <Text
                      style={[styles.saveButtonText, colorStyles.saveButtonText]}
                    >
                      حفظ التذكير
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

export default AddReminderModal;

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
    countBadgeText: {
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
    timeValueText: {
      color: accentPrimary,
    },
    dropdownMenu: {
      backgroundColor: colors.background,
      borderColor: colors.border,
    },
    dropdownOptionBorder: {
      borderBottomColor: colors.border,
    },
    dropdownOptionSelected: {
      backgroundColor: primaryContainer,
    },
    dropdownOptionText: {
      color: colors.text,
    },
    dropdownOptionTextSelected: {
      color: accentPrimary,
    },
    stepButton: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    stepButtonText: {
      color: accentPrimary,
    },
    presetChip: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    presetChipSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    presetChipText: {
      color: colors.text,
    },
    presetChipTextSelected: {
      color: '#FFFFFF',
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
  countBadgeText: {
    ...typography.labelSm,
    fontVariant: ['tabular-nums'],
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
  timeValueText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 15,
    lineHeight: 22,
    fontVariant: ['tabular-nums'],
  },
  twoColRow: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 12,
  },
  halfCol: {
    flex: 1,
    gap: 4,
  },
  dropdownMenu: {
    marginTop: 4,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  zikrDropdownMenu: {
    maxHeight: 180,
  },
  dropdownOption: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  dropdownOptionBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dropdownOptionText: {
    flex: 1,
    fontFamily: fontFamilies.tajawalMedium,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  timePickerPanel: {
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  stepperRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepButton: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  stepButtonText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 12,
    writingDirection: 'rtl',
  },
  timePreviewText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
  presetsGrid: {
    direction: 'rtl',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
  },
  presetChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  presetChipText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 12,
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
