import type { TextStyle } from 'react-native';

/**
 * Loaded Google Font family names registered via expo-font in App.tsx.
 * Each weight maps to its own registered font family name so iOS, Android,
 * and Web resolve the exact typeface without synthetic weight fallback.
 */
export const fontFamilies = {
  cairoRegular: 'Cairo_400Regular',
  cairoMedium: 'Cairo_500Medium',
  cairoSemiBold: 'Cairo_600SemiBold',
  cairoBold: 'Cairo_700Bold',
  tajawalRegular: 'Tajawal_400Regular',
  tajawalMedium: 'Tajawal_500Medium',
  tajawalBold: 'Tajawal_700Bold',
} as const;

type TypographyStyle = Pick<
  TextStyle,
  'fontFamily' | 'fontSize' | 'lineHeight' | 'fontVariant'
>;

/**
 * Typography scale matching DESIGN.md:
 * - Cairo for display counters, screen titles, headings, labels, and buttons
 * - Tajawal for Azkar verses, virtues, descriptions, and settings copy
 * - Tabular numerals (`tabular-nums`) for counters, timers, and prayer times
 */
export const typography = {
  displayXl: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 48,
    lineHeight: 56,
    fontVariant: ['tabular-nums'],
  },
  displayXlMobile: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 32,
    lineHeight: 40,
    fontVariant: ['tabular-nums'],
  },
  displayLg: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 36,
    lineHeight: 44,
    fontVariant: ['tabular-nums'],
  },
  displayLgMobile: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 28,
    lineHeight: 36,
    fontVariant: ['tabular-nums'],
  },
  headlineLg: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 24,
    lineHeight: 34,
  },
  headlineMd: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 20,
    lineHeight: 28,
  },
  headlineSm: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 18,
    lineHeight: 26,
  },
  bodyAzkar: {
    fontFamily: fontFamilies.tajawalMedium,
    fontSize: 20,
    lineHeight: 34,
  },
  bodyLg: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 16,
    lineHeight: 26,
  },
  bodyMd: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 15,
    lineHeight: 24,
  },
  bodyTabular: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  labelLg: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 16,
    lineHeight: 20,
  },
  labelMd: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 14,
    lineHeight: 20,
  },
  labelSm: {
    fontFamily: fontFamilies.cairoMedium,
    fontSize: 12,
    lineHeight: 16,
  },
} as const satisfies Record<string, TypographyStyle>;
