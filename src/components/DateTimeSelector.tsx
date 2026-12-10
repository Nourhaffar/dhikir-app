import React, { useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { CalendarBlank, Clock } from 'phosphor-react-native';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

export type DateTimeSelectorMode = 'time' | 'date' | 'datetime';

export interface DateTimeSelectorProps {
  mode: DateTimeSelectorMode;
  value: Date;
  onChange: (date: Date) => void;
  label?: string;
  minimumDate?: Date;
  maximumDate?: Date;
  disabled?: boolean;
}

type ActivePicker = 'date' | 'time' | 'datetime' | null;

const ARABIC_WEEKDAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
] as const;

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
] as const;

function formatArabicDate(date: Date): string {
  const weekday = ARABIC_WEEKDAYS[date.getDay()] ?? '';
  const day = toArabicDigits(date.getDate());
  const month = ARABIC_MONTHS[date.getMonth()] ?? '';
  const year = toArabicDigits(date.getFullYear());
  return `${weekday}، ${day} ${month} ${year}`;
}

function formatArabicTime(date: Date): string {
  const hour24 = date.getHours();
  const minute = date.getMinutes();
  const period = hour24 >= 12 ? 'م' : 'ص';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const hourText = String(hour12).padStart(2, '0');
  const minText = String(minute).padStart(2, '0');
  return `${toArabicDigits(`${hourText}:${minText}`)} ${period}`;
}

function mergeDatePart(base: Date, picked: Date): Date {
  const merged = new Date(base);
  merged.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
  return merged;
}

function mergeTimePart(base: Date, picked: Date): Date {
  const merged = new Date(base);
  merged.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
  return merged;
}

function getModalTitle(mode: DateTimeSelectorMode): string {
  switch (mode) {
    case 'date':
      return 'اختر التاريخ';
    case 'datetime':
      return 'اختر التاريخ والوقت';
    case 'time':
    default:
      return 'اختر الوقت';
  }
}

export function DateTimeSelector({
  mode,
  value,
  onChange,
  label,
  minimumDate,
  maximumDate,
  disabled = false,
}: DateTimeSelectorProps) {
  const { colors, mode: themeMode } = useTheme();
  const isDark = themeMode === 'dark';

  const [activePicker, setActivePicker] = useState<ActivePicker>(null);
  const [draftDate, setDraftDate] = useState<Date>(() => new Date(value));

  const surfaceMuted = isDark ? '#1A2B23' : '#F4F0E8';
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;

  const formattedDate = useMemo(() => formatArabicDate(value), [value]);
  const formattedTime = useMemo(() => formatArabicTime(value), [value]);

  const openPicker = useCallback(
    (target: Exclude<ActivePicker, null>) => {
      if (disabled) {
        return;
      }
      setDraftDate(new Date(value));
      setActivePicker(target);
    },
    [disabled, value]
  );

  const handleAndroidChange = useCallback(
    (event: DateTimePickerEvent, selectedDate?: Date) => {
      const currentTarget = activePicker;
      setActivePicker(null);

      if (event.type !== 'set' || !selectedDate) {
        return;
      }

      if (currentTarget === 'date') {
        onChange(mergeDatePart(value, selectedDate));
      } else if (currentTarget === 'time') {
        onChange(mergeTimePart(value, selectedDate));
      } else {
        onChange(selectedDate);
      }
    },
    [activePicker, onChange, value]
  );

  const handleIosChange = useCallback(
    (_event: DateTimePickerEvent, selectedDate?: Date) => {
      if (selectedDate) {
        setDraftDate(selectedDate);
      }
    },
    []
  );

  const handleStepWeb = useCallback(
    (deltaMinutes: number, deltaDays = 0) => {
      setDraftDate((prev) => {
        const next = new Date(prev);
        if (deltaDays !== 0) {
          next.setDate(next.getDate() + deltaDays);
        }
        if (deltaMinutes !== 0) {
          next.setMinutes(next.getMinutes() + deltaMinutes);
        }
        return next;
      });
    },
    []
  );

  const handleConfirmModal = useCallback(() => {
    const nextValue = new Date(draftDate);
    nextValue.setSeconds(0, 0);
    onChange(nextValue);
    setActivePicker(null);
  }, [draftDate, onChange]);

  const handleTriggerPress = useCallback(() => {
    if (Platform.OS === 'android') {
      openPicker(mode === 'date' ? 'date' : 'time');
      return;
    }
    openPicker(mode);
  }, [mode, openPicker]);

  const androidMode: 'date' | 'time' =
    activePicker === 'date' ? 'date' : 'time';

  return (
    <View style={[styles.wrapper, disabled && styles.disabledWrapper]}>
      {label ? (
        <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      ) : null}

      {mode === 'datetime' && Platform.OS === 'android' ? (
        <View style={styles.dualRow}>
          <TouchableOpacity
            onPress={() => openPicker('date')}
            disabled={disabled}
            activeOpacity={0.8}
            style={[
              styles.selectorButton,
              styles.dualChip,
              { backgroundColor: surfaceMuted, borderColor: colors.border },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`اختيار التاريخ: ${formattedDate}`}
          >
            <CalendarBlank size={18} weight="duotone" color={accentPrimary} />
            <Text
              style={[styles.valueText, { color: colors.text }]}
              numberOfLines={1}
            >
              {formattedDate}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => openPicker('time')}
            disabled={disabled}
            activeOpacity={0.8}
            style={[
              styles.selectorButton,
              styles.dualTimeChip,
              { backgroundColor: surfaceMuted, borderColor: colors.border },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`اختيار الوقت: ${formattedTime}`}
          >
            <Clock size={18} weight="duotone" color={accentPrimary} />
            <Text
              style={[styles.valueText, { color: accentPrimary }]}
              numberOfLines={1}
            >
              {formattedTime}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          onPress={handleTriggerPress}
          disabled={disabled}
          activeOpacity={0.8}
          style={[
            styles.selectorButton,
            { backgroundColor: surfaceMuted, borderColor: colors.border },
          ]}
          accessibilityRole="button"
          accessibilityLabel={
            mode === 'date'
              ? `اختيار التاريخ: ${formattedDate}`
              : mode === 'datetime'
                ? `اختيار التاريخ والوقت: ${formattedDate}، ${formattedTime}`
                : `اختيار الوقت: ${formattedTime}`
          }
        >
          <View style={styles.valueRow}>
            {mode === 'date' ? (
              <CalendarBlank size={18} weight="duotone" color={accentPrimary} />
            ) : (
              <Clock size={18} weight="duotone" color={accentPrimary} />
            )}
            <Text
              style={[
                styles.valueText,
                { color: mode === 'time' ? accentPrimary : colors.text },
              ]}
              numberOfLines={1}
            >
              {mode === 'date'
                ? formattedDate
                : mode === 'datetime'
                  ? `${formattedDate} • ${formattedTime}`
                  : formattedTime}
            </Text>
          </View>
        </TouchableOpacity>
      )}

      {Platform.OS === 'android' && activePicker !== null ? (
        <DateTimePicker
          value={draftDate}
          mode={androidMode}
          display="default"
          is24Hour={false}
          minimumDate={androidMode === 'date' ? minimumDate : undefined}
          maximumDate={androidMode === 'date' ? maximumDate : undefined}
          onChange={handleAndroidChange}
        />
      ) : null}

      <Modal
        visible={Platform.OS !== 'android' && activePicker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActivePicker(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setActivePicker(null)}
        >
          <Pressable
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={() => undefined}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {getModalTitle(mode)}
            </Text>

            <Text style={[styles.modalPreview, { color: accentPrimary }]}>
              {mode === 'date'
                ? formatArabicDate(draftDate)
                : mode === 'datetime'
                  ? `${formatArabicDate(draftDate)} • ${formatArabicTime(draftDate)}`
                  : formatArabicTime(draftDate)}
            </Text>

            {Platform.OS === 'ios' ? (
              <View style={styles.iosPickerWrap}>
                <DateTimePicker
                  value={draftDate}
                  mode={mode}
                  display="spinner"
                  locale="ar"
                  themeVariant={isDark ? 'dark' : 'light'}
                  accentColor={colors.primary}
                  textColor={colors.text}
                  minimumDate={minimumDate}
                  maximumDate={maximumDate}
                  onChange={handleIosChange}
                  style={styles.iosPicker}
                />
              </View>
            ) : (
              <View style={styles.webStepperWrap}>
                {mode !== 'time' ? (
                  <View style={styles.webStepperRow}>
                    <TouchableOpacity
                      onPress={() => handleStepWeb(0, -1)}
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: surfaceMuted,
                          borderColor: colors.border,
                        },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[styles.stepBtnText, { color: accentPrimary }]}
                      >
                        - ١ يوم
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleStepWeb(0, 1)}
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: surfaceMuted,
                          borderColor: colors.border,
                        },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[styles.stepBtnText, { color: accentPrimary }]}
                      >
                        + ١ يوم
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {mode !== 'date' ? (
                  <View style={styles.webStepperRow}>
                    <TouchableOpacity
                      onPress={() => handleStepWeb(-1)}
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: surfaceMuted,
                          borderColor: colors.border,
                        },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[styles.stepBtnText, { color: accentPrimary }]}
                      >
                        - ١ د
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleStepWeb(-60)}
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: surfaceMuted,
                          borderColor: colors.border,
                        },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[styles.stepBtnText, { color: accentPrimary }]}
                      >
                        - ١ س
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleStepWeb(60)}
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: surfaceMuted,
                          borderColor: colors.border,
                        },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[styles.stepBtnText, { color: accentPrimary }]}
                      >
                        + ١ س
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleStepWeb(1)}
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: surfaceMuted,
                          borderColor: colors.border,
                        },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[styles.stepBtnText, { color: accentPrimary }]}
                      >
                        + ١ د
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setActivePicker(null)}
                style={[
                  styles.modalBtn,
                  { backgroundColor: surfaceMuted },
                ]}
                accessibilityRole="button"
              >
                <Text style={[styles.cancelText, { color: colors.text }]}>
                  إلغاء
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleConfirmModal}
                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                accessibilityRole="button"
              >
                <Text style={styles.confirmText}>تأكيد</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export default DateTimeSelector;

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  disabledWrapper: {
    opacity: 0.5,
  },
  label: {
    fontFamily: fontFamilies.cairoMedium,
    fontSize: 13,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  dualRow: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 10,
  },
  selectorButton: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 46,
  },
  dualChip: {
    flex: 1.4,
    justifyContent: 'flex-start',
  },
  dualTimeChip: {
    flex: 1,
    justifyContent: 'center',
  },
  valueRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  valueText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    writingDirection: 'rtl',
    flexShrink: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  modalTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 18,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  modalPreview: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 17,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  iosPickerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iosPicker: {
    width: '100%',
    height: 190,
  },
  webStepperWrap: {
    gap: 10,
  },
  webStepperRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  stepBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  stepBtnText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 13,
    writingDirection: 'rtl',
  },
  modalActions: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  cancelText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 15,
    writingDirection: 'rtl',
  },
  confirmText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 15,
    color: '#FFFFFF',
    writingDirection: 'rtl',
  },
});
