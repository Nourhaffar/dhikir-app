import React, { useCallback, useEffect, useRef } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { lightColors } from '../theme/colors';
import { fontFamilies } from '../theme/typography';

const ENTER_DURATION_MS = 240;
const EXIT_DURATION_MS = 280;
const DEFAULT_HOLD_DURATION_MS = 1500;

export interface OpeningScreenProps {
  /** Called once the opening screen finishes fading out. */
  onFinish?: () => void;
  /** How long (in ms) the opening screen remains visible before fading out. */
  holdDurationMs?: number;
}

/**
 * Opening screen ("الترحيب والإعداد — ذكر") matching the Stitch design:
 * deep emerald surface (#0F5132) with the centered "ذكر" wordmark in soft cream (#F8F4EC).
 */
export function OpeningScreen({
  onFinish,
  holdDurationMs = DEFAULT_HOLD_DURATION_MS,
}: OpeningScreenProps) {
  const containerOpacity = useSharedValue(1);
  const wordmarkOpacity = useSharedValue(0);
  const wordmarkScale = useSharedValue(0.95);

  const hasDismissedRef = useRef(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (hasDismissedRef.current || !onFinish) {
      return;
    }
    hasDismissedRef.current = true;

    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    containerOpacity.value = withTiming(0, {
      duration: EXIT_DURATION_MS,
      easing: Easing.out(Easing.ease),
    });

    exitTimerRef.current = setTimeout(() => {
      onFinish();
    }, EXIT_DURATION_MS);
  }, [containerOpacity, onFinish]);

  useEffect(() => {
    const enterEasing = Easing.bezier(0.2, 0, 0, 1);
    wordmarkOpacity.value = withTiming(1, {
      duration: ENTER_DURATION_MS,
      easing: enterEasing,
    });
    wordmarkScale.value = withTiming(1, {
      duration: ENTER_DURATION_MS,
      easing: enterEasing,
    });

    if (onFinish) {
      holdTimerRef.current = setTimeout(() => {
        dismiss();
      }, holdDurationMs);
    }

    return () => {
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
      }
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
      }
    };
  }, [dismiss, holdDurationMs, onFinish, wordmarkOpacity, wordmarkScale]);

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  const wordmarkAnimatedStyle = useAnimatedStyle(() => ({
    opacity: wordmarkOpacity.value,
    transform: [{ scale: wordmarkScale.value }],
  }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.container, containerAnimatedStyle]}
    >
      <SafeAreaView style={styles.safeArea}>
        <Pressable
          style={styles.content}
          onPress={dismiss}
          accessibilityRole="header"
          accessibilityLabel="ذكر"
        >
          <Animated.Text
            style={[styles.title, wordmarkAnimatedStyle]}
            allowFontScaling={false}
          >
            ذكر
          </Animated.Text>
        </Pressable>
      </SafeAreaView>
    </Animated.View>
  );
}

export default OpeningScreen;

const styles = StyleSheet.create({
  container: {
    backgroundColor: lightColors.primary,
    zIndex: 100,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  title: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 96,
    lineHeight: 110,
    color: lightColors.background,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
});
