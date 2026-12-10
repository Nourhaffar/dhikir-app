import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import {
  ArrowRight,
  BellRinging,
  CalendarBlank,
  CaretLeft,
  MapPin,
  MapPinArea,
  Plus,
  Repeat,
  SpeakerHigh,
  Trash,
  Vibrate,
  type Icon as PhosphorIcon,
} from 'phosphor-react-native';
import { db } from '../db/database';
import type { SettingsStackParamList } from '../navigation/types';
import { getAllAddresses } from '../services/LocationDB';
import {
  NotificationService,
  REMINDER_IDENTIFIERS,
} from '../services/NotificationService';
import { useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies, typography } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

interface ActiveNotificationRow {
  notification_id: number;
  azkar_id: number;
  notification_type: number;
  status: number;
  zikr_name: string | null;
  zikr_content: string | null;
  address_names: string | null;
}

const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_ACCENT_CONTAINER = '#FFEFCE';
const PALETTE_ON_ACCENT_CONTAINER = '#3D2E00';
const PALETTE_ON_SURFACE_SECONDARY = '#484741';

const ISTIGFAR_REMINDER_TITLE = 'حان وقت الاستغفار';
const ISTIGFAR_REMINDER_BODY =
  'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ - رطّب لسانك بذكر الله.';

function parseTimeParts(timeStr: string): { hour: number; minute: number } {
  const [hRaw, mRaw] = timeStr.split(':');
  const hour = Number(hRaw);
  const minute = Number(mRaw);
  return {
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 9,
    minute: Number.isInteger(minute) && minute >= 0 && minute <= 59 ? minute : 0,
  };
}

function getNotificationTypeLabel(typeCode: number): string {
  switch (typeCode) {
    case 2:
      return 'تذكير محدد';
    case 3:
      return 'تذكير حسب المكان';
    case 1:
    default:
      return 'تذكير دوري';
  }
}

function getNotificationTypeIcon(typeCode: number): PhosphorIcon {
  switch (typeCode) {
    case 2:
      return CalendarBlank;
    case 3:
      return MapPin;
    case 1:
    default:
      return Repeat;
  }
}

function formatActiveCountLabel(count: number): string {
  const ar = toArabicDigits(count);
  if (count === 0) return 'لا توجد تذكيرات';
  if (count === 1) return 'تذكير واحد';
  if (count === 2) return 'تذكيران';
  if (count <= 10) return `${ar} تذكيرات`;
  return `${ar} تذكيراً`;
}

export function NotificationManagementScreen() {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );

  const navigation =
    useNavigation<NativeStackNavigationProp<SettingsStackParamList>>();

  const haptics = useSettings((state) => state.haptics);
  const istigfarReminder = useSettings((state) => state.istigfarReminder);
  const soundEnabled = useSettings((state) => state.soundEnabled);
  const istigfarReminderTime = useSettings(
    (state) => state.istigfarReminderTime
  );
  const setSetting = useSettings((state) => state.setSetting);

  const remindersEnabled = istigfarReminder === 'true';
  const vibrationEnabled = haptics === 'true';
  const isSoundEnabled = soundEnabled === 'true';

  const [activeNotifications, setActiveNotifications] = useState<
    ActiveNotificationRow[]
  >([]);
  const [savedAddressCount, setSavedAddressCount] = useState<number>(0);

  const refreshActiveNotifications = useCallback(() => {
    try {
      const rows = db.getAllSync<ActiveNotificationRow>(
        `SELECT n.notification_id,
                n.azkar_id,
                n.notification_type,
                n.status,
                a.name AS zikr_name,
                d.content AS zikr_content,
                GROUP_CONCAT(addr.name, '، ') AS address_names
         FROM notification n
         LEFT JOIN azkar a ON n.azkar_id = a.azkar_id
         LEFT JOIN azkar_description d
           ON n.azkar_id = d.azkar_id AND d.language = 0
         LEFT JOIN address_to_notification atn
           ON n.notification_id = atn.notification_id
         LEFT JOIN address addr
           ON atn.address_id = addr.address_id
         WHERE n.status = 1
         GROUP BY n.notification_id
         ORDER BY n.notification_id DESC`
      );
      setActiveNotifications(rows);
    } catch {
      setActiveNotifications([]);
    }

    try {
      setSavedAddressCount(getAllAddresses().length);
    } catch {
      setSavedAddressCount(0);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshActiveNotifications();
    }, [refreshActiveNotifications])
  );

  const triggerHaptic = useCallback(() => {
    if (vibrationEnabled) {
      void Haptics.selectionAsync();
    }
  }, [vibrationEnabled]);

  const scheduleIstigfarNotification = useCallback(
    async (timeStr: string, withSound: boolean): Promise<string | null> => {
      const { hour, minute } = parseTimeParts(timeStr);
      return NotificationService.scheduleNotification({
        id: REMINDER_IDENTIFIERS.ISTIGFAR_DAILY,
        title: ISTIGFAR_REMINDER_TITLE,
        body: ISTIGFAR_REMINDER_BODY,
        type: 'time',
        trigger: { hour, minute, repeats: true },
        sound: withSound,
      });
    },
    []
  );

  const handleToggleGlobalReminders = useCallback(
    async (value: boolean) => {
      triggerHaptic();
      setSetting('istigfarReminder', value ? 'true' : 'false');
      if (value) {
        const scheduledId = await scheduleIstigfarNotification(
          istigfarReminderTime,
          isSoundEnabled
        );
        if (!scheduledId && Platform.OS !== 'web') {
          setSetting('istigfarReminder', 'false');
        }
      } else {
        await NotificationService.cancelNotification(
          REMINDER_IDENTIFIERS.ISTIGFAR_DAILY
        );
      }
    },
    [
      isSoundEnabled,
      istigfarReminderTime,
      scheduleIstigfarNotification,
      setSetting,
      triggerHaptic,
    ]
  );

  const handleToggleVibration = useCallback(
    (value: boolean) => {
      if (value) {
        void Haptics.selectionAsync();
      }
      setSetting('haptics', value ? 'true' : 'false');
    },
    [setSetting]
  );

  const handleToggleSound = useCallback(
    async (value: boolean) => {
      triggerHaptic();
      setSetting('soundEnabled', value ? 'true' : 'false');
      if (remindersEnabled) {
        await scheduleIstigfarNotification(istigfarReminderTime, value);
      }
    },
    [
      istigfarReminderTime,
      remindersEnabled,
      scheduleIstigfarNotification,
      setSetting,
      triggerHaptic,
    ]
  );

  const handleDeactivateNotification = useCallback(
    (item: ActiveNotificationRow) => {
      const displayName =
        item.zikr_name?.trim() ||
        item.zikr_content?.trim() ||
        'هذا التذكير';
      Alert.alert(
        'إيقاف التذكير',
        `هل تريد إيقاف تذكير "${displayName}"؟`,
        [
          { text: 'إلغاء', style: 'cancel' },
          {
            text: 'إيقاف',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                triggerHaptic();
                db.runSync(
                  'UPDATE notification SET status = 0 WHERE notification_id = ?',
                  [item.notification_id]
                );
                await NotificationService.cancelNotification(
                  `notif_${item.notification_id}`
                );
                refreshActiveNotifications();
              })();
            },
          },
        ]
      );
    },
    [refreshActiveNotifications, triggerHaptic]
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
              navigation.navigate('AddNotification');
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
              {formatActiveCountLabel(activeNotifications.length)}
            </Text>
          </View>

          <View style={[styles.summaryCard, colorStyles.card]}>
            <Text style={[styles.summaryLabel, colorStyles.mutedText]}>
              حالة التنبيهات
            </Text>
            <Text
              style={[styles.summaryValueSecondary, colorStyles.titleText]}
              numberOfLines={1}
            >
              {remindersEnabled ? 'مفعّلة' : 'متوقفة'}
            </Text>
          </View>
        </View>

        {/* Notification Toggles Section (moved from Settings) */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
            التنبيهات والتفاعل
          </Text>
          <View style={[styles.cardGroup, colorStyles.card]}>
            <View style={styles.toggleRow}>
              <View style={styles.toggleLabelGroup}>
                <BellRinging
                  size={20}
                  weight="duotone"
                  color={remindersEnabled ? colors.primary : colors.textMuted}
                />
                <Text style={[styles.toggleLabel, colorStyles.titleText]}>
                  تفعيل التذكيرات
                </Text>
              </View>
              <Switch
                value={remindersEnabled}
                onValueChange={(value) => {
                  void handleToggleGlobalReminders(value);
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
                accessibilityLabel="تفعيل التذكيرات"
              />
            </View>

            <View style={[styles.divider, colorStyles.divider]} />

            <View style={styles.toggleRow}>
              <View style={styles.toggleLabelGroup}>
                <Vibrate
                  size={20}
                  weight="duotone"
                  color={vibrationEnabled ? colors.primary : colors.textMuted}
                />
                <Text style={[styles.toggleLabel, colorStyles.titleText]}>
                  الاهتزاز
                </Text>
              </View>
              <Switch
                value={vibrationEnabled}
                onValueChange={handleToggleVibration}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
                accessibilityLabel="الاهتزاز"
              />
            </View>

            <View style={[styles.divider, colorStyles.divider]} />

            <View style={styles.toggleRow}>
              <View style={styles.toggleLabelGroup}>
                <SpeakerHigh
                  size={20}
                  weight="duotone"
                  color={isSoundEnabled ? colors.primary : colors.textMuted}
                />
                <Text style={[styles.toggleLabel, colorStyles.titleText]}>
                  الإشعارات الصوتية
                </Text>
              </View>
              <Switch
                value={isSoundEnabled}
                onValueChange={(value) => {
                  void handleToggleSound(value);
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
                accessibilityLabel="الإشعارات الصوتية"
              />
            </View>
          </View>
        </View>

        {/* Geofence Addresses Shortcut */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
            التذكير حسب المكان
          </Text>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic();
              navigation.navigate('SavedAddresses');
            }}
            activeOpacity={0.8}
            style={[styles.cardGroup, styles.addressNavCard, colorStyles.card]}
            accessibilityRole="button"
            accessibilityLabel="العناوين المحفوظة"
          >
            <View style={styles.reminderInfoGroup}>
              <View
                style={[styles.smallIconBox, colorStyles.accentIconBox]}
              >
                <MapPinArea
                  size={20}
                  weight="duotone"
                  color={isDark ? colors.gold : PALETTE_ON_ACCENT_CONTAINER}
                />
              </View>
              <View style={styles.reminderTextGroup}>
                <Text style={[styles.toggleLabel, colorStyles.titleText]}>
                  العناوين المحفوظة
                </Text>
                <Text
                  style={[styles.reminderSubtitle, colorStyles.mutedText]}
                  numberOfLines={1}
                >
                  {savedAddressCount > 0
                    ? `${toArabicDigits(savedAddressCount)} مواقع محفوظة • إدارة المواقع ونطاق الخريطة`
                    : 'أضف عنواناً على الخريطة التفاعلية للتذكير عند الوصول'}
                </Text>
              </View>
            </View>
            <CaretLeft size={18} weight="bold" color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Custom Azkar Notifications (DB) */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              تذكيرات الأذكار المخصصة
            </Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic();
                navigation.navigate('AddNotification');
              }}
              activeOpacity={0.8}
              style={[styles.inlineAddBtn, colorStyles.iconBoxPrimary]}
              accessibilityRole="button"
              accessibilityLabel="إضافة تذكير ذكر مخصص"
            >
              <Plus
                size={14}
                weight="bold"
                color={isDark ? colors.primaryLight : colors.primary}
              />
              <Text style={[styles.inlineAddText, colorStyles.primaryText]}>
                إضافة تذكير
              </Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.cardGroup, colorStyles.card]}>
            {activeNotifications.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={[styles.emptyText, colorStyles.mutedText]}>
                  لا توجد تذكيرات مخصصة نشطة حالياً. اضغط على "إضافة تذكير"
                  لجدولة ذكر محدد.
                </Text>
              </View>
            ) : (
              activeNotifications.map((item, index) => {
                const TypeIcon = getNotificationTypeIcon(
                  item.notification_type
                );
                const zikrTitle =
                  item.zikr_name?.trim() ||
                  item.zikr_content?.trim() ||
                  `ذكر رقم ${toArabicDigits(item.azkar_id)}`;

                return (
                  <React.Fragment key={item.notification_id}>
                    {index > 0 ? (
                      <View style={[styles.divider, colorStyles.divider]} />
                    ) : null}
                    <View style={styles.toggleRow}>
                      <View style={styles.reminderInfoGroup}>
                        <View
                          style={[
                            styles.smallIconBox,
                            colorStyles.iconBoxPrimary,
                          ]}
                        >
                          <TypeIcon
                            size={18}
                            weight="duotone"
                            color={isDark ? colors.primaryLight : colors.primary}
                          />
                        </View>
                        <View style={styles.reminderTextGroup}>
                          <Text
                            style={[styles.toggleLabel, colorStyles.titleText]}
                            numberOfLines={1}
                          >
                            {zikrTitle}
                          </Text>
                          <Text
                            style={[
                              styles.reminderSubtitle,
                              colorStyles.mutedText,
                            ]}
                            numberOfLines={1}
                          >
                            {item.notification_type === 3
                              ? `${getNotificationTypeLabel(item.notification_type)} • ${
                                  item.address_names?.trim() || 'غير مرتبط بعنوان'
                                }`
                              : getNotificationTypeLabel(item.notification_type)}
                          </Text>
                        </View>
                      </View>

                      <TouchableOpacity
                        onPress={() => handleDeactivateNotification(item)}
                        hitSlop={8}
                        style={[styles.deleteBtn, colorStyles.deleteBtn]}
                        accessibilityRole="button"
                        accessibilityLabel={`إيقاف تذكير ${zikrTitle}`}
                      >
                        <Trash
                          size={18}
                          weight="regular"
                          color={colors.danger}
                        />
                      </TouchableOpacity>
                    </View>
                  </React.Fragment>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

export default NotificationManagementScreen;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;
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
    divider: {
      backgroundColor: colors.border,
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
    accentIconBox: {
      backgroundColor: accentContainer,
    },
    deleteBtn: {
      backgroundColor: isDark ? '#2B1618' : '#FEF2F2',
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
  cardGroup: {
    borderRadius: 16,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
    overflow: 'hidden',
  },
  addressNavCard: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  toggleRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  toggleLabelGroup: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  toggleLabel: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  reminderInfoGroup: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  smallIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  reminderTextGroup: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  reminderSubtitle: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  inlineAddBtn: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  inlineAddText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 13,
    writingDirection: 'rtl',
  },
  emptyBox: {
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  deleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
