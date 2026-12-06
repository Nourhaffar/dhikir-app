import React, { useCallback, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { CaretRight } from 'phosphor-react-native';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies } from '../theme/typography';

export interface HeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBackPress?: () => void;
  rightAction?: ReactNode;
  leftAction?: ReactNode;
  transparent?: boolean;
}

export function Header({
  title,
  subtitle,
  showBack = false,
  onBackPress,
  rightAction,
  leftAction,
  transparent = false,
}: HeaderProps) {
  const { colors } = useTheme();
  const navigation = useNavigation();

  const handleBackPress = useCallback(() => {
    if (onBackPress) {
      onBackPress();
      return;
    }
    navigation.goBack();
  }, [navigation, onBackPress]);

  const containerBackground = transparent ? 'transparent' : colors.background;

  return (
    <SafeAreaView
      edges={['top']}
      style={{ backgroundColor: containerBackground }}
    >
      <View
        style={[
          styles.container,
          { backgroundColor: containerBackground },
        ]}
      >
        {/* Left Action - pushed to the far left; acts as spacer pushing title to the right */}
        <View style={styles.leftSpacer}>{leftAction}</View>

        {/* Title and Right Actions - grouped on the far right */}
        <View style={styles.rightGroup}>
          <View style={styles.titleGroup}>
            <Text
              style={[styles.title, { color: colors.text }]}
              numberOfLines={1}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                style={[styles.subtitle, { color: colors.textMuted }]}
                numberOfLines={1}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>

          {rightAction}

          {showBack ? (
            <Pressable
              onPress={handleBackPress}
              accessibilityRole="button"
              accessibilityLabel="رجوع"
              hitSlop={8}
              style={({ pressed }) => [
                styles.backButton,
                { opacity: pressed ? 0.65 : 1 },
              ]}
            >
              <CaretRight weight="bold" size={24} color={colors.text} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

export default Header;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    minHeight: 72,
    paddingVertical: 12,
    width: '100%',
    gap: 12,
  },
  leftSpacer: {
    flex: 1,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexShrink: 1,
  },
  titleGroup: {
    alignItems: 'flex-end',
    flexShrink: 1,
  },
  title: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 22,
    lineHeight: 30,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  subtitle: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  backButton: {
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
