import React, { useEffect } from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

interface AnimatedCounterTextProps {
  value: number;
  style?: StyleProp<TextStyle>;
}

/**
 * Animates counter number changes with a subtle fade-in and upward slide
 * whenever a new `key` (the current count) mounts this component.
 */
export function AnimatedCounterText({ value, style }: AnimatedCounterTextProps) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(8);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 180 });
    translateY.value = withTiming(0, { duration: 180 });
  }, [opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.Text style={[style, animatedStyle]}>{value}</Animated.Text>
  );
}

export default AnimatedCounterText;
