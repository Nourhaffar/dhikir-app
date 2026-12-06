import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import {
  ArrowRight,
  Bed,
  MapPin,
  MoonStars,
  Plus,
  Sparkle,
  Sun,
  type Icon as PhosphorIcon,
} from 'phosphor-react-native';
import AddReminderModal from '../components/AddReminderModal';
import {
  type NewReminderInput,
  type ReminderFrequency,
  type ReminderIconType,
  type ReminderItem,
  type ReminderTone,
  useReminders,
} from '../store/useReminders';
import { useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_ACCENT_CONTAINER = '#FFEFCE';
const PALETTE_ON_ACCENT_CONTAINER = '#3D2E00';
const PALETTE_SURFACE_MUTED = '#F4F0E8';
const PALETTE_ON_SURFACE_SECONDARY = '#484741';

function getReminderIcon(iconType: ReminderIconType): PhosphorIcon {
  switch (iconType) {
    case 'sun':
      return Sun;
    case 'moon':
      return MoonStars;
    case 'bedtime':
      return Bed;
    case 'location':
      return MapPin;
    case 'sparkles':
    case 'spa':
    default:
      return Sparkle;
  }
}

function getFrequencyLabel(frequency: ReminderFrequency): string {
  switch (frequency) {
    case 'hourly':
      return 'كل ساعة';
    case '3hours':
      return 'كل ٣ ساعات';
    case 'friday':
      return 'كل جمعة';
    case 'daily':
    default:
      return 'يومياً';
  }
}

function formatArabicTime12h(time24: string, padHour = true): string {
  const [hRaw, mRaw] = time24.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  const hour24 = Number.isInteger(h) && h >= 0 && h <= 23 ? h : 12;
  const minute = Number.isInteger(m) && m >= 0 && m <= 59 ? m : 0;
  const period = hour24 >= 12 ? 'م' : 'ص';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const hourText = padHour ? String(hour12).padStart(2, '0') : String(hour12);
  const minText = String(minute).padStart(2, '0');
  return `${toArabicDigits(`${hourText}:${minText}`)} ${period}`;
}

function formatReminderSchedule(item: ReminderItem): string {
  if (item.trigger_type === 'address') {
    return `عند الوصول • ${item.address ?? 'الموقع المحدد'}`;
  }
  return `${getFrequencyLabel(item.frequency)} • ${formatArabicTime12h(item.time)}`;
}

function formatActiveCountLabel(count: number): string {
  const ar = toArabicDigits(count);
  if (count === 0) return 'لا توجد تذكيرات';
  if (count === 1) return 'تذكير واحد';
  if (count === 2) return 'تذكيران';
  if (count <= 10) return `${ar} تذكيرات`;
  return `${ar} تذكيراً`;
}

function formatTotalAlertsLabel(count: number): string {
  const ar = toArabicDigits(count);
  if (count === 1) return 'تنبيه واحد';
  if (count === 2) return 'تنبيهان';
  if (count <= 10) return `${ar} تنبيهات`;
  return `${ar} تنبيهاً`;
}

function getNextReminderSummary(reminders: ReminderItem[]): string {
  const activeTimeReminders = reminders.filter(
    (r) => r.enabled && r.trigger_type === 'time'
  );
  if (activeTimeReminders.length === 0) {
    const activeAddress = reminders.find(
      (r) => r.enabled && r.trigger_type === 'address'
    );
    if (activeAddress) {
      return activeAddress.address ?? activeAddress.title;
    }
    return 'لا يوجد تذكير نشط';
  }

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const withMinutes = activeTimeReminders
    .map((item) => {
      const [hRaw, mRaw] = item.time.split(':');
      const total = Number(hRaw) * 60 + Number(mRaw);
      const delta = Number.isFinite(total)
        ? (total - currentMinutes + 1440) % 1440
        : 1440;
      return { item, delta: delta === 0 ? 1440 : delta };
    })
    .sort((a, b) => a.delta - b.delta);

  const next = withMinutes[0]?.item ?? activeTimeReminders[0];
  const shortTitle = next.title.replace('أذكار ', '').replace('تذكير ', '');
  return `${formatArabicTime12h(next.time, false)} • ${shortTitle}`;
}

export function NotificationManagementScreen() {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );

  const navigation = useNavigation();
  const vibrationEnabled = useSettings((state) => state.haptics === 'true');

  const reminders = useReminders((state) => state.reminders);
  const addReminder = useReminders((state) => state.addReminder);
  const toggleReminder = useReminders((state) => state.toggleReminder);
  const deleteReminder = useReminders((state) => state.deleteReminder);

  const [addModalVisible, setAddModalVisible] = useState<boolean>(false);

  const activeCount = useMemo(
    () => reminders.filter((item) => item.enabled).length,
    [reminders]
  );

  const nextReminderText = useMemo(
    () => getNextReminderSummary(reminders),
    [reminders]
  );

  const triggerHaptic = useCallback(() => {
    if (vibrationEnabled) {
      void Haptics.selectionAsync();
    }
  }, [vibrationEnabled]);

  const handleToggle = useCallback(
    (id: number) => {
      triggerHaptic();
      toggleReminder(id);
    },
    [toggleReminder, triggerHaptic]
  );

  const handleSaveReminder = useCallback(
    (input: NewReminderInput) => {
      triggerHaptic();
      addReminder(input);
      setAddModalVisible(false);
    },
    [addReminder, triggerHaptic]
  );

  const handleLongPressReminder = useCallback(
    (item: ReminderItem) => {
      Alert.alert(
        'حذف التذكير',
        `هل تريد حذف "${item.title}"؟`,
        [
          { text: 'إلغاء', style: 'cancel' },
          {
            text: 'حذف',
            style: 'destructive',
            onPress: () => {
              triggerHaptic();
              deleteReminder(item.id);
            },
          },
        ]
      );
    },
    [deleteReminder, triggerHaptic]
  );

  const getToneStyle = useCallback(
    (tone: ReminderTone) => {
      switch (tone) {
        case 'accent':
          return {
            container: colorStyles.iconBoxAccent,
            iconColor: isDark ? colors.gold : PALETTE_ON_ACCENT_CONTAINER,
          };
        case 'muted':
          return {
            container: colorStyles.iconBoxMuted,
            iconColor: isDark ? colors.textMuted : PALETTE_ON_SURFACE_SECONDARY,
          };
        case 'primary':
        default:
          return {
            container: colorStyles.iconBoxPrimary,
            iconColor: isDark ? colors.primaryLight : colors.primary,
          };
      }
    },
    [colorStyles, colors.gold, colors.primary, colors.primaryLight, colors.textMuted, isDark]
  );

  return (
    <View style={[styles.container, colorStyles.container]}>
      <SafeAreaView edges={['top']} style={colorStyles.container}>
        {/* Contextual Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            activeOpacity={0.75}
            style={[styles.backButton, colorStyles.backButton]}
            accessibilityRole="button"
            accessibilityLabel="رجوع إلى الإعدادات"
          >
            <ArrowRight size={20} weight="bold" color={colors.text} />
          </TouchableOpacity>

          <Text style={[styles.headerTitle, colorStyles.headerTitle]}>
            إدارة الإشعارات
          </Text>

          <TouchableOpacity
            onPress={() => {
              triggerHaptic();
              setAddModalVisible(true);
            }}
            activeOpacity={0.85}
            style={[styles.addButton, colorStyles.addButton]}
            accessibilityRole="button"
            accessibilityLabel="إضافة تذكير جديد"
          >
            <Plus size={22} weight="bold" color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Summary Status Strip */}
        <View style={styles.summaryStrip}>
          <View style={[styles.summaryCard, colorStyles.card]}>
            <Text style={[styles.summaryLabel, colorStyles.mutedText]}>
              الإشعارات النشطة
            </Text>
            <Text
              style={[styles.summaryValuePrimary, colorStyles.primaryText]}
              numberOfLines={1}
            >
              {formatActiveCountLabel(activeCount)}
            </Text>
          </View>

          <View style={[styles.summaryCard, colorStyles.card]}>
            <Text style={[styles.summaryLabel, colorStyles.mutedText]}>
              التذكير القادم
            </Text>
            <Text
              style={[styles.summaryValueSecondary, colorStyles.titleText]}
              numberOfLines={1}
            >
              {nextReminderText}
            </Text>
          </View>
        </View>

        {/* Scheduled Reminders List */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              التذكيرات المجدولة
            </Text>
            <Text style={[styles.sectionCount, colorStyles.mutedText]}>
              {formatTotalAlertsLabel(reminders.length)}
            </Text>
          </View>

          <View style={styles.list}>
            {reminders.map((item) => {
              const IconComponent = getReminderIcon(item.icon_type);
              const toneStyle = getToneStyle(item.tone);
              return (
                <Pressable
                  key={item.id}
                  onLongPress={() => handleLongPressReminder(item)}
                  style={({ pressed }) => [
                    styles.reminderCard,
                    colorStyles.card,
                    pressed && styles.cardPressed,
                  ]}
                  accessibilityLabel={`${item.title}، ${formatReminderSchedule(item)}`}
                >
                  <View style={styles.reminderInfoGroup}>
                    <View style={[styles.iconBox, toneStyle.container]}>
                      <IconComponent
                        size={22}
                        weight="duotone"
                        color={toneStyle.iconColor}
                      />
                    </View>
                    <View style={styles.reminderTextGroup}>
                      <Text
                        style={[styles.reminderTitle, colorStyles.titleText]}
                        numberOfLines={1}
                      >
                        {item.title}
                      </Text>
                      <Text
                        style={[
                          styles.reminderSubtitle,
                          colorStyles.mutedText,
                        ]}
                        numberOfLines={1}
                      >
                        {formatReminderSchedule(item)}
                      </Text>
                    </View>
                  </View>

                  <Switch
                    value={item.enabled}
                    onValueChange={() => handleToggle(item.id)}
                    trackColor={{ false: colors.border, true: colors.primary }}
                    thumbColor="#FFFFFF"
                    accessibilityLabel={`تفعيل تذكير ${item.title}`}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <AddReminderModal
        visible={addModalVisible}
        onClose={() => setAddModalVisible(false)}
        onSave={handleSaveReminder}
      />
    </View>
  );
}

export default NotificationManagementScreen;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;
  const surfaceMuted = isDark ? '#1A2B23' : PALETTE_SURFACE_MUTED;
  const primaryContainer = isDark ? '#172C22' : PALETTE_PRIMARY_CONTAINER;
  const accentContainer = isDark ? '#33290D' : PALETTE_ACCENT_CONTAINER;
  const sectionHeadingColor = isDark
    ? colors.textMuted
    : PALETTE_ON_SURFACE_SECONDARY;

  return StyleSheet.create({
    container: {
      backgroundColor: colors.background,
    },
    backButton: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    headerTitle: {
      color: colors.text,
    },
    addButton: {
      backgroundColor: colors.primary,
      shadowColor: colors.primary,
    },
    card: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    mutedText: {
      color: colors.textMuted,
    },
    primaryText: {
      color: accentPrimary,
    },
    titleText: {
      color: colors.text,
    },
    sectionHeading: {
      color: sectionHeadingColor,
    },
    iconBoxPrimary: {
      backgroundColor: primaryContainer,
    },
    iconBoxAccent: {
      backgroundColor: accentContainer,
    },
    iconBoxMuted: {
      backgroundColor: surfaceMuted,
    },
  });
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 12,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...typography.headlineMd,
    textAlign: 'center',
    writingDirection: 'rtl',
    flex: 1,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 4,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 20,
  },
  summaryStrip: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 12,
  },
  summaryCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  summaryLabel: {
    ...typography.labelSm,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  summaryValuePrimary: {
    ...typography.headlineMd,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  summaryValueSecondary: {
    ...typography.headlineSm,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  section: {
    gap: 12,
  },
  sectionHeaderRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeading: {
    ...typography.headlineSm,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  sectionCount: {
    ...typography.labelSm,
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
  list: {
    gap: 12,
  },
  reminderCard: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  cardPressed: {
    opacity: 0.92,
  },
  reminderInfoGroup: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  reminderTextGroup: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  reminderTitle: {
    ...typography.headlineSm,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  reminderSubtitle: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
