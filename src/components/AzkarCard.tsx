import React, { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { CheckCircle } from 'phosphor-react-native';
import { useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

export type Azkar = {
  azkar_id: number;
  category_id?: number;
  target_count: number | null;
  is_daily: number;
  content: string;
  name?: string | null;
};

export interface AzkarCardProps {
  title?: string;
  text: string;
  virtue?: string;
  target: number;
  current: number;
  showCounter?: boolean;
  onTap: () => void;
}

function AzkarCardComponent({
  title,
  text,
  virtue,
  target,
  current,
  showCounter = true,
  onTap,
}: AzkarCardProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );
  const hapticsEnabled = useSettings((state) => state.haptics === 'true');

  const scale = useSharedValue(1);
  const checkScale = useSharedValue(1);
  const isCompleted = showCounter && current >= target;
  const prevCompletedRef = useRef<boolean>(isCompleted);
  const hasTitle = Boolean(title && title.trim().length > 0);
  const hasVirtue = Boolean(virtue && virtue.trim().length > 0);
  const showFooter = hasVirtue || showCounter;
  const countLabel = `${toArabicDigits(current)} / ${toArabicDigits(target)}`;

  useEffect(() => {
    if (isCompleted && !prevCompletedRef.current) {
      checkScale.value = 0.8;
      checkScale.value = withSpring(1, { damping: 10, stiffness: 220 });
    } else if (!isCompleted) {
      checkScale.value = 1;
    }
    prevCompletedRef.current = isCompleted;
  }, [checkScale, isCompleted]);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const checkAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
  }));

  const handlePress = useCallback(() => {
    if (!showCounter || isCompleted) {
      return;
    }

    if (hapticsEnabled) {
      Vibration.vibrate(20);
    }

    // Subtle press pulse 1 -> 0.97 -> 1 (150ms total)
    scale.value = withSequence(
      withTiming(0.97, { duration: 75 }),
      withTiming(1, { duration: 75 })
    );

    onTap();
  }, [hapticsEnabled, isCompleted, onTap, scale, showCounter]);

  const cardContent = (
    <>
      {hasTitle ? (
        <Text style={[styles.azkarTitle, colorStyles.azkarTitle]}>
          {title}
        </Text>
      ) : null}

      <Text style={[styles.azkarText, colorStyles.azkarText]}>{text}</Text>

      {showFooter ? (
        <View
          style={[
            styles.footerRow,
            colorStyles.footerRow,
            !hasVirtue && styles.footerRowNoVirtue,
          ]}
        >
          {hasVirtue ? (
            <Text style={[styles.virtueText, colorStyles.virtueText]}>
              {virtue}
            </Text>
          ) : null}

          {showCounter ? (
            <Animated.View style={checkAnimatedStyle}>
              <TouchableOpacity
                onPress={handlePress}
                disabled={isCompleted}
                activeOpacity={0.85}
                style={[
                  styles.counterButton,
                  colorStyles.counterButton,
                  isCompleted && colorStyles.counterButtonCompleted,
                ]}
                accessibilityRole="button"
                accessibilityLabel={
                  isCompleted ? 'مكتمل' : `${current} من ${target}`
                }
                accessibilityState={{ disabled: isCompleted }}
              >
                {isCompleted ? (
                  <CheckCircle
                    size={16}
                    weight="fill"
                    color={isDark ? colors.gold : PALETTE_ON_ACCENT_CONTAINER}
                  />
                ) : null}
                <Text
                  style={[
                    styles.counterText,
                    colorStyles.counterText,
                    isCompleted && colorStyles.counterTextCompleted,
                  ]}
                  numberOfLines={1}
                >
                  {countLabel}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          ) : null}
        </View>
      ) : null}
    </>
  );

  return (
    <Animated.View
      entering={FadeInDown.duration(300).withInitialValues({
        transform: [{ translateY: 12 }],
      })}
      style={[styles.animatedWrapper, cardAnimatedStyle]}
    >
      {showCounter ? (
        <Pressable
          onPress={handlePress}
          disabled={isCompleted}
          style={[styles.card, colorStyles.card]}
          accessibilityRole="button"
          accessibilityState={{ disabled: isCompleted }}
        >
          {cardContent}
        </Pressable>
      ) : (
        <View style={[styles.card, colorStyles.card]}>{cardContent}</View>
      )}
    </Animated.View>
  );
}

AzkarCardComponent.displayName = 'AzkarCard';

export const AzkarCard = memo(AzkarCardComponent);
export default AzkarCard;

const PALETTE_ACCENT_CONTAINER = '#FFEFCE';
const PALETTE_ON_ACCENT_CONTAINER = '#3D2E00';

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;
  const accentContainer = isDark ? '#2B2313' : PALETTE_ACCENT_CONTAINER;
  const onAccentContainer = isDark ? colors.gold : PALETTE_ON_ACCENT_CONTAINER;

  return StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    azkarTitle: {
      color: accentPrimary,
    },
    azkarText: {
      color: colors.text,
    },
    footerRow: {
      borderTopColor: colors.border,
    },
    virtueText: {
      color: colors.textMuted,
    },
    counterButton: {
      backgroundColor: colors.primary,
    },
    counterButtonCompleted: {
      backgroundColor: accentContainer,
    },
    counterText: {
      color: '#FFFFFF',
    },
    counterTextCompleted: {
      color: onAccentContainer,
    },
  });
}

const styles = StyleSheet.create({
  animatedWrapper: {
    marginBottom: 12,
  },
  card: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  azkarTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'right',
    writingDirection: 'rtl',
    marginBottom: 8,
  },
  azkarText: {
    ...typography.bodyAzkar,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  footerRow: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    direction: 'rtl',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  footerRowNoVirtue: {
    justifyContent: 'flex-end',
  },
  virtueText: {
    flex: 1,
    ...typography.bodyMd,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  counterButton: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 9999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minWidth: 74,
  },
  counterText: {
    ...typography.labelMd,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
});
