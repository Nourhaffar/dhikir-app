import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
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
import * as Haptics from 'expo-haptics';
import { ArrowCounterClockwise, Check, X } from 'phosphor-react-native';
import {
  AzkarProgressService,
  type QuickTasbihOption,
} from '../services/AzkarProgressService';
import { useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

export interface QuickTasbihModalProps {
  visible: boolean;
  options: QuickTasbihOption[];
  initialAzkarId?: number | null;
  onClose: () => void;
  onLogUpdated: () => void;
}

const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_RING_GOLD = 'rgba(201, 162, 39, 0.4)';
const PALETTE_BORDER_PRIMARY_SOFT = 'rgba(15, 81, 50, 0.22)';

export function QuickTasbihModal({
  visible,
  options,
  initialAzkarId,
  onClose,
  onLogUpdated,
}: QuickTasbihModalProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );

  const hapticsEnabled = useSettings((state) => state.haptics === 'true');

  const [selectedAzkarId, setSelectedAzkarId] = useState<number | null>(null);
  const [sessionCounts, setSessionCounts] = useState<Record<number, number>>({});

  const circleScale = useSharedValue(1);
  const glowOpacity = useSharedValue(0);

  const circleAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: circleScale.value }],
  }));

  const glowAnimatedStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  useEffect(() => {
    if (!visible) {
      return;
    }
    setSessionCounts({});
    if (
      initialAzkarId !== null &&
      initialAzkarId !== undefined &&
      options.some((opt) => opt.azkar_id === initialAzkarId)
    ) {
      setSelectedAzkarId(initialAzkarId);
    } else if (options.length > 0) {
      setSelectedAzkarId(options[0].azkar_id);
    } else {
      setSelectedAzkarId(null);
    }
  }, [initialAzkarId, options, visible]);

  const selectedOption = useMemo(() => {
    if (options.length === 0) {
      return null;
    }
    return (
      options.find((opt) => opt.azkar_id === selectedAzkarId) ?? options[0]
    );
  }, [options, selectedAzkarId]);

  const currentCount = selectedOption
    ? (sessionCounts[selectedOption.azkar_id] ?? 0)
    : 0;

  const handleSelectOption = useCallback(
    (azkarId: number) => {
      if (hapticsEnabled) {
        void Haptics.selectionAsync();
      }
      setSelectedAzkarId(azkarId);
    },
    [hapticsEnabled]
  );

  const handleTapTasbih = useCallback(() => {
    if (!selectedOption) {
      return;
    }

    const nextCount = currentCount + 1;
    const target = selectedOption.targetCount;

    if (hapticsEnabled) {
      if (
        (target !== null && target > 0 && nextCount === target) ||
        ((target === null || target <= 0) && nextCount % 33 === 0)
      ) {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        );
      } else {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    }

    circleScale.value = withSequence(
      withTiming(0.94, { duration: 100 }),
      withTiming(1, { duration: 100 })
    );
    glowOpacity.value = 0.6;
    glowOpacity.value = withTiming(0, { duration: 360 });

    AzkarProgressService.incrementAzkar(
      selectedOption.azkar_id,
      selectedOption.category_id,
      target ?? 1
    );

    setSessionCounts((prev) => ({
      ...prev,
      [selectedOption.azkar_id]: nextCount,
    }));
    onLogUpdated();
  }, [
    circleScale,
    currentCount,
    glowOpacity,
    hapticsEnabled,
    onLogUpdated,
    selectedOption,
  ]);

  const handleResetSession = useCallback(() => {
    if (!selectedOption) {
      return;
    }
    if (hapticsEnabled) {
      void Haptics.selectionAsync();
    }
    setSessionCounts((prev) => ({
      ...prev,
      [selectedOption.azkar_id]: 0,
    }));
  }, [hapticsEnabled, selectedOption]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={styles.backdropDismissArea}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="إغلاق نافذة التسبيح"
        />

        <View style={[styles.sheet, colorStyles.sheet]}>
          <View style={[styles.handleBar, colorStyles.handleBar]} />

          {/* Modal Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTextGroup}>
              <Text style={[styles.title, colorStyles.title]}>تسبيح سريع</Text>
              <Text style={[styles.subtitle, colorStyles.subtitle]}>
                تُسجّل كل تسبيحة تلقائياً في السجل
              </Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              activeOpacity={0.75}
              style={[styles.closeButton, colorStyles.closeButton]}
              accessibilityRole="button"
              accessibilityLabel="إغلاق"
            >
              <X size={18} weight="bold" color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Option Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScrollContent}
            style={styles.chipsScroll}
          >
            {options.map((opt) => {
              const isSelected = selectedOption?.azkar_id === opt.azkar_id;
              return (
                <TouchableOpacity
                  key={opt.azkar_id}
                  onPress={() => handleSelectOption(opt.azkar_id)}
                  activeOpacity={0.8}
                  style={[
                    styles.optionChip,
                    colorStyles.optionChip,
                    isSelected && colorStyles.optionChipActive,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                >
                  <Text
                    style={[
                      styles.optionChipText,
                      colorStyles.optionChipText,
                      isSelected && colorStyles.optionChipTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {opt.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {selectedOption ? (
            <View style={styles.body}>
              <View style={[styles.zikrBox, colorStyles.zikrBox]}>
                <Text style={[styles.zikrContent, colorStyles.zikrContent]}>
                  {selectedOption.content}
                </Text>
                {selectedOption.targetCount !== null &&
                selectedOption.targetCount > 0 ? (
                  <View style={[styles.targetBadge, colorStyles.targetBadge]}>
                    <Text
                      style={[
                        styles.targetBadgeText,
                        colorStyles.targetBadgeText,
                      ]}
                    >
                      {`الهدف اليومي: ${toArabicDigits(selectedOption.targetCount)}`}
                    </Text>
                  </View>
                ) : null}
              </View>

              <Animated.View style={circleAnimatedStyle}>
                <Pressable
                  onPress={handleTapTasbih}
                  style={[styles.circleButton, colorStyles.circleButton]}
                  accessibilityRole="button"
                  accessibilityLabel={`${selectedOption.title}، العدد الحالي ${currentCount}`}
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
                    style={[
                      styles.circleInnerRing,
                      colorStyles.circleInnerRing,
                    ]}
                  />
                  <Text style={[styles.circleCount, colorStyles.circleCount]}>
                    {toArabicDigits(currentCount)}
                  </Text>
                  <Text style={[styles.circleHint, colorStyles.circleHint]}>
                    اضغط للتسبيح
                  </Text>
                </Pressable>
              </Animated.View>

              <View style={styles.footerActions}>
                <TouchableOpacity
                  onPress={handleResetSession}
                  activeOpacity={0.8}
                  style={[styles.resetButton, colorStyles.resetButton]}
                  accessibilityRole="button"
                  accessibilityLabel="تصفير عداد الجلسة"
                >
                  <ArrowCounterClockwise
                    size={16}
                    weight="bold"
                    color={colors.textMuted}
                  />
                  <Text style={[styles.resetText, colorStyles.resetText]}>
                    تصفير الجلسة
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={onClose}
                  activeOpacity={0.85}
                  style={[styles.doneButton, colorStyles.doneButton]}
                  accessibilityRole="button"
                  accessibilityLabel="إتمام وإغلاق"
                >
                  <Check size={16} weight="bold" color="#FFFFFF" />
                  <Text style={styles.doneButtonText}>تم</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

export default QuickTasbihModal;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;
  const ringGold = isDark ? 'rgba(212, 175, 55, 0.35)' : PALETTE_RING_GOLD;
  const borderPrimarySoft = isDark
    ? 'rgba(27, 122, 75, 0.45)'
    : PALETTE_BORDER_PRIMARY_SOFT;

  return StyleSheet.create({
    sheet: {
      backgroundColor: colors.background,
      borderColor: colors.border,
    },
    handleBar: {
      backgroundColor: colors.border,
    },
    title: {
      color: colors.text,
    },
    subtitle: {
      color: colors.textMuted,
    },
    closeButton: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    optionChip: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    optionChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    optionChipText: {
      color: colors.text,
    },
    optionChipTextActive: {
      color: '#FFFFFF',
    },
    zikrBox: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    zikrContent: {
      color: colors.text,
    },
    targetBadge: {
      backgroundColor: isDark ? '#172C22' : PALETTE_PRIMARY_CONTAINER,
    },
    targetBadgeText: {
      color: accentPrimary,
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
    circleCount: {
      color: accentPrimary,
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
    doneButton: {
      backgroundColor: colors.primary,
    },
  });
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.42)',
    justifyContent: 'flex-end',
  },
  backdropDismissArea: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 16,
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
  },
  headerRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerTextGroup: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 2,
  },
  title: {
    ...typography.headlineMd,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  subtitle: {
    ...typography.labelSm,
    fontFamily: fontFamilies.tajawalRegular,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsScroll: {
    direction: 'rtl',
    flexGrow: 0,
  },
  chipsScrollContent: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  optionChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: 190,
  },
  optionChipText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 12,
    writingDirection: 'rtl',
  },
  body: {
    alignItems: 'center',
    gap: 16,
  },
  zikrBox: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
    gap: 10,
  },
  zikrContent: {
    fontFamily: fontFamilies.tajawalMedium,
    fontSize: 18,
    lineHeight: 30,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  targetBadge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  targetBadgeText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
  circleButton: {
    width: 176,
    height: 176,
    borderRadius: 88,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 5,
  },
  circleInnerRing: {
    position: 'absolute',
    top: 10,
    bottom: 10,
    left: 10,
    right: 10,
    borderRadius: 78,
    borderWidth: 2,
  },
  circleGlowRing: {
    position: 'absolute',
    top: -2,
    bottom: -2,
    left: -2,
    right: -2,
    borderRadius: 88,
    borderWidth: 3,
  },
  circleCount: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 40,
    lineHeight: 48,
    fontVariant: ['tabular-nums'],
  },
  circleHint: {
    fontFamily: fontFamilies.cairoMedium,
    fontSize: 12,
    writingDirection: 'rtl',
  },
  footerActions: {
    width: '100%',
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 4,
  },
  resetButton: {
    flex: 1,
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 11,
  },
  resetText: {
    ...typography.labelMd,
    writingDirection: 'rtl',
  },
  doneButton: {
    flex: 1,
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    paddingVertical: 11,
  },
  doneButtonText: {
    ...typography.labelMd,
    color: '#FFFFFF',
    writingDirection: 'rtl',
  },
});
