export const lightColors = {
  primary: '#0F5132',
  primaryLight: '#1B7A4B',
  background: '#F8F4EC',
  card: '#FFFFFF',
  gold: '#C9A227',
  text: '#1A1A1A',
  textMuted: '#6B7280',
  border: '#E5E0D5',
  danger: '#DC2626',
  success: '#16A34A',
};

export type ThemeColors = typeof lightColors;

export const darkColors: ThemeColors = {
  primary: '#1B7A4B',
  primaryLight: '#289A60',
  background: '#0B1410',
  card: '#12201A',
  gold: '#D4AF37',
  text: '#F5F5F5',
  textMuted: '#9CA3AF',
  border: '#1F2E27',
  danger: '#F87171',
  success: '#34D399',
};

// TODO: Remove temporary fallback once all legacy imports are migrated to useTheme()
export const colors = lightColors;
