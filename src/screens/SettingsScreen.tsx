import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  getAddressesWithNotificationCount,
  getAllAddresses,
  getNotificationsForAddress,
  type AddressWithNotificationCount,
  type Notification as AddressNotification,
} from '../services/LocationDB';
import { REMINDERS_ANDROID_CHANNEL_ID } from '../services/GeofenceTask';
import {
  NOTIFICATION_CATEGORIES,
  NotificationService,
  REMINDER_IDENTIFIERS,
} from '../services/NotificationService';
import {
  Bell,
  BellRinging,
  CaretLeft,
  Clock,
  DeviceMobile,
  HandsPraying,
  Info,
  MapPin,
  Moon,
  NavigationArrow,
  Palette,
  PaperPlaneTilt,
  Plus,
  SlidersHorizontal,
  SpeakerHigh,
  Sun,
  Timer,
  Trash,
  Vibrate,
  Wrench,
  X,
  type Icon as PhosphorIcon,
} from 'phosphor-react-native';
import type { SettingsStackParamList } from '../navigation/types';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies } from '../theme/typography';
import Header from '../components/Header';
import { useReminders } from '../store/useReminders';
import { type ThemeMode, useSettings } from '../store/useSettings';
import { toArabicDigits } from '../utils/arabicDigits';

type TimeEditTarget = 'istigfar' | 'salawat' | 'quietStart' | 'quietEnd' | null;

const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_SURFACE_MUTED = '#F4F0E8';

const ISTIGFAR_REMINDER_TITLE = 'حان وقت الاستغفار';
const ISTIGFAR_REMINDER_BODY =
  'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ - رطّب لسانك بذكر الله.';

const MOCK_MOSQUE_GEOFENCE = {
  latitude: 24.7136,
  longitude: 46.6753,
  radius: 200,
  title: 'تذكير المسجد والذكر',
  body: 'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ - حافظ على ذكر الله.',
} as const;

const THEME_OPTIONS: ReadonlyArray<{
  mode: ThemeMode;
  label: string;
  icon: PhosphorIcon;
}> = [
  { mode: 'light', label: 'فاتح', icon: Sun },
  { mode: 'dark', label: 'داكن', icon: Moon },
  { mode: 'system', label: 'النظام', icon: DeviceMobile },
];

function parseTimeParts(timeStr: string): { hour: number; minute: number } {
  const [hRaw, mRaw] = timeStr.split(':');
  const hour = Number(hRaw);
  const minute = Number(mRaw);
  return {
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 9,
    minute: Number.isInteger(minute) && minute >= 0 && minute <= 59 ? minute : 0,
  };
}

function formatTimeParts(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function createDateFromTimeParts(hour: number, minute: number): Date {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date;
}

function formatActiveRemindersSubtitle(count: number): string {
  if (count === 0) return 'لا توجد تذكيرات نشطة';
  if (count === 1) return 'تذكير واحد نشط';
  if (count === 2) return 'تذكيران نشطان';
  const ar = toArabicDigits(count);
  if (count <= 10) return `${ar} تذكيرات نشطة`;
  return `${ar} تذكيراً نشطاً`;
}

function getTimeModalTitle(target: TimeEditTarget): string {
  switch (target) {
    case 'istigfar':
      return 'وقت تذكير الاستغفار';
    case 'salawat':
      return 'وقت تذكير الصلاة على النبي ﷺ';
    case 'quietStart':
      return 'بداية ساعات الهدوء';
    case 'quietEnd':
      return 'نهاية ساعات الهدوء';
    default:
      return '';
  }
}

export function SettingsScreen() {
  const { colors, mode } = useTheme();
  const colorStyles = useMemo(
    () => makeColorStyles(colors, mode === 'dark'),
    [colors, mode]
  );

  const navigation =
    useNavigation<NativeStackNavigationProp<SettingsStackParamList>>();

  const themeMode = useSettings((state) => state.themeMode);
  const haptics = useSettings((state) => state.haptics);
  const istigfarReminder = useSettings((state) => state.istigfarReminder);
  const soundEnabled = useSettings((state) => state.soundEnabled);
  const istigfarReminderTime = useSettings(
    (state) => state.istigfarReminderTime
  );
  const salawatReminderTime = useSettings(
    (state) => state.salawatReminderTime
  );
  const quietHoursEnabled = useSettings((state) => state.quietHoursEnabled);
  const quietHoursStart = useSettings((state) => state.quietHoursStart);
  const quietHoursEnd = useSettings((state) => state.quietHoursEnd);
  const locationCity = useSettings((state) => state.locationCity);
  const locationLatitude = useSettings((state) => state.locationLatitude);
  const locationLongitude = useSettings((state) => state.locationLongitude);
  const setSetting = useSettings((state) => state.setSetting);

  const reminders = useReminders((state) => state.reminders);
  const activeRemindersCount = useMemo(
    () => reminders.filter((item) => item.enabled).length,
    [reminders]
  );

  const remindersEnabled = istigfarReminder === 'true';
  const vibrationEnabled = haptics === 'true';
  const isSoundEnabled = soundEnabled === 'true';
  const isQuietHoursEnabled = quietHoursEnabled === 'true';

  const [editingTarget, setEditingTarget] = useState<TimeEditTarget>(null);
  const [draftDate, setDraftDate] = useState<Date>(() =>
    createDateFromTimeParts(9, 0)
  );
  const [refreshingLocation, setRefreshingLocation] = useState<boolean>(false);
  const [startingLocationReminder, setStartingLocationReminder] =
    useState<boolean>(false);
  const [locationReminderActive, setLocationReminderActive] =
    useState<boolean>(false);
  const [addresses, setAddresses] = useState<AddressWithNotificationCount[]>(
    []
  );
  const [addingLocation, setAddingLocation] = useState<boolean>(false);
  const [pendingCoords, setPendingCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [addressNameDraft, setAddressNameDraft] = useState<string>('');
  const [addressNameError, setAddressNameError] = useState<string | null>(null);
  const [selectedAddress, setSelectedAddress] =
    useState<AddressWithNotificationCount | null>(null);
  const [linkedNotifications, setLinkedNotifications] = useState<
    AddressNotification[]
  >([]);

  const refreshAddresses = useCallback(() => {
    try {
      setAddresses(getAddressesWithNotificationCount());
    } catch {
      setAddresses([]);
    }
  }, []);

  useEffect(() => {
    refreshAddresses();
    let active = true;
    void NotificationService.isLocationTrackingActive().then((isTracking) => {
      if (active) {
        setLocationReminderActive(isTracking);
      }
    });
    return () => {
      active = false;
    };
  }, [refreshAddresses]);

  const triggerToggleHaptic = useCallback(() => {
    if (vibrationEnabled) {
      void Haptics.selectionAsync();
    }
  }, [vibrationEnabled]);

  const scheduleIstigfarNotification = useCallback(
    async (timeStr: string): Promise<string | null> => {
      const { hour, minute } = parseTimeParts(timeStr);
      return NotificationService.scheduleTimeBasedNotification(
        REMINDER_IDENTIFIERS.ISTIGFAR_DAILY,
        ISTIGFAR_REMINDER_TITLE,
        ISTIGFAR_REMINDER_BODY,
        hour,
        minute
      );
    },
    []
  );

  const handleToggleReminders = useCallback(
    async (value: boolean) => {
      triggerToggleHaptic();
      setSetting('istigfarReminder', value ? 'true' : 'false');
      if (value) {
        const scheduledId =
          await scheduleIstigfarNotification(istigfarReminderTime);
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
      istigfarReminderTime,
      scheduleIstigfarNotification,
      setSetting,
      triggerToggleHaptic,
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
      triggerToggleHaptic();
      setSetting('soundEnabled', value ? 'true' : 'false');
      if (remindersEnabled) {
        await scheduleIstigfarNotification(istigfarReminderTime);
      }
    },
    [
      istigfarReminderTime,
      remindersEnabled,
      scheduleIstigfarNotification,
      setSetting,
      triggerToggleHaptic,
    ]
  );

  const handleSelectThemeMode = useCallback(
    (nextMode: ThemeMode) => {
      triggerToggleHaptic();
      setSetting('themeMode', nextMode);
    },
    [setSetting, triggerToggleHaptic]
  );

  const handleToggleQuietHours = useCallback(
    (value: boolean) => {
      triggerToggleHaptic();
      setSetting('quietHoursEnabled', value ? 'true' : 'false');
    },
    [setSetting, triggerToggleHaptic]
  );

  const handleOpenTimePicker = useCallback(
    (target: Exclude<TimeEditTarget, null>) => {
      let current = istigfarReminderTime;
      if (target === 'salawat') current = salawatReminderTime;
      else if (target === 'quietStart') current = quietHoursStart;
      else if (target === 'quietEnd') current = quietHoursEnd;
      const { hour, minute } = parseTimeParts(current);
      setDraftDate(createDateFromTimeParts(hour, minute));
      setEditingTarget(target);
    },
    [
      istigfarReminderTime,
      quietHoursEnd,
      quietHoursStart,
      salawatReminderTime,
    ]
  );

  const saveTimeForTarget = useCallback(
    (target: Exclude<TimeEditTarget, null>, hour: number, minute: number) => {
      const formattedTime = formatTimeParts(hour, minute);
      const keyMap: Record<Exclude<TimeEditTarget, null>, string> = {
        istigfar: 'istigfarReminderTime',
        salawat: 'salawatReminderTime',
        quietStart: 'quietHoursStart',
        quietEnd: 'quietHoursEnd',
      };
      setSetting(keyMap[target], formattedTime);

      if (target === 'istigfar' && remindersEnabled) {
        void NotificationService.scheduleTimeBasedNotification(
          REMINDER_IDENTIFIERS.ISTIGFAR_DAILY,
          ISTIGFAR_REMINDER_TITLE,
          ISTIGFAR_REMINDER_BODY,
          hour,
          minute
        );
      }
    },
    [remindersEnabled, setSetting]
  );

  const handleTimePickerChange = useCallback(
    (event: DateTimePickerEvent, selectedDate?: Date) => {
      if (Platform.OS === 'android') {
        const target = editingTarget;
        setEditingTarget(null);
        if (event.type === 'set' && selectedDate && target) {
          saveTimeForTarget(
            target,
            selectedDate.getHours(),
            selectedDate.getMinutes()
          );
        }
        return;
      }

      if (selectedDate) {
        setDraftDate(selectedDate);
      }
    },
    [editingTarget, saveTimeForTarget]
  );

  const handleStepWebMinutes = useCallback((deltaMinutes: number) => {
    setDraftDate((prev) => {
      const totalMinutes =
        (prev.getHours() * 60 + prev.getMinutes() + deltaMinutes + 1440) % 1440;
      return createDateFromTimeParts(
        Math.floor(totalMinutes / 60),
        totalMinutes % 60
      );
    });
  }, []);

  const handleSaveTime = useCallback(() => {
    if (!editingTarget) {
      return;
    }

    saveTimeForTarget(
      editingTarget,
      draftDate.getHours(),
      draftDate.getMinutes()
    );
    setEditingTarget(null);
  }, [draftDate, editingTarget, saveTimeForTarget]);

  const prepareTestNotificationAsync = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web') {
      Alert.alert('غير مدعوم', 'الإشعارات المحلية غير مدعومة على المتصفح.');
      return false;
    }
    return NotificationService.prepareLocalNotificationAsync();
  }, []);

  const handleTestImmediateNotification = useCallback(async () => {
    triggerToggleHaptic();
    try {
      const ready = await prepareTestNotificationAsync();
      if (!ready) {
        return;
      }

      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'إشعار تجريبي',
          body: 'هذا إشعار فوري للتأكد من أن النظام يعمل',
          categoryIdentifier: NOTIFICATION_CATEGORIES.ISTIGFAR_REMINDER,
          color: colors.primary,
          sound: isSoundEnabled ? 'default' : false,
        },
        trigger: null,
      });
    } catch {
      Alert.alert('خطأ', 'تعذر إرسال الإشعار التجريبي الفوري.');
    }
  }, [
    colors.primary,
    isSoundEnabled,
    prepareTestNotificationAsync,
    triggerToggleHaptic,
  ]);

  const handleTestDelayedNotification = useCallback(async () => {
    triggerToggleHaptic();
    try {
      const ready = await prepareTestNotificationAsync();
      if (!ready) {
        return;
      }

      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'إشعار مجدول',
          body: 'سيظهر هذا الإشعار بعد دقيقة واحدة',
          color: colors.primary,
          sound: isSoundEnabled ? 'default' : false,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 60,
          ...(Platform.OS === 'android'
            ? { channelId: REMINDERS_ANDROID_CHANNEL_ID }
            : {}),
        },
      });

      Alert.alert('تمت الجدولة', 'سيظهر الإشعار التجريبي بعد دقيقة واحدة.');
    } catch {
      Alert.alert('خطأ', 'تعذر جدولة الإشعار التجريبي.');
    }
  }, [
    colors.primary,
    isSoundEnabled,
    prepareTestNotificationAsync,
    triggerToggleHaptic,
  ]);

  const handleSimulateGeofenceEntry = useCallback(async () => {
    triggerToggleHaptic();
    try {
      const savedAddresses = getAllAddresses();
      const firstAddress = savedAddresses[0];
      if (!firstAddress) {
        Alert.alert(
          'لا توجد مواقع محفوظة',
          'يرجى إضافة موقع من قسم "أماكن التذكير" أولاً لتجربة محاكاة الدخول.'
        );
        return;
      }

      const linkedAzkar = NotificationService.getNotificationsForAddress(
        firstAddress.address_id
      );
      if (linkedAzkar.length === 0) {
        Alert.alert(
          'لا توجد أذكار مرتبطة',
          `الموقع "${firstAddress.name}" لا يحتوي على أذكار مرتبطة في قاعدة البيانات.`
        );
        return;
      }

      const firstZikrText =
        linkedAzkar[0].text?.trim() || 'رطّب لسانك بذكر الله.';

      const ready = await prepareTestNotificationAsync();
      if (!ready) {
        return;
      }

      await Notifications.scheduleNotificationAsync({
        content: {
          title: `تذكير من موقع: ${firstAddress.name}`,
          body: firstZikrText,
          categoryIdentifier: NOTIFICATION_CATEGORIES.ISTIGFAR_REMINDER,
          color: colors.primary,
          sound: isSoundEnabled ? 'default' : false,
        },
        trigger: null,
      });
    } catch {
      Alert.alert('خطأ', 'تعذر محاكاة إشعار الدخول للموقع.');
    }
  }, [
    colors.primary,
    isSoundEnabled,
    prepareTestNotificationAsync,
    triggerToggleHaptic,
  ]);

  const handleEnableLocationReminder = useCallback(async () => {
    if (startingLocationReminder) {
      return;
    }

    triggerToggleHaptic();
    setStartingLocationReminder(true);
    try {
      const parsedLat = Number(locationLatitude);
      const parsedLng = Number(locationLongitude);
      const latitude = Number.isFinite(parsedLat)
        ? parsedLat
        : MOCK_MOSQUE_GEOFENCE.latitude;
      const longitude = Number.isFinite(parsedLng)
        ? parsedLng
        : MOCK_MOSQUE_GEOFENCE.longitude;

      const started = await NotificationService.startLocationTracking(
        latitude,
        longitude,
        MOCK_MOSQUE_GEOFENCE.radius,
        MOCK_MOSQUE_GEOFENCE.title,
        MOCK_MOSQUE_GEOFENCE.body
      );

      if (started) {
        setLocationReminderActive(true);
        Alert.alert(
          'تذكير الموقع',
          'تم تفعيل تذكير الموقع بنجاح عند الاقتراب من الإحداثيات المحددة.'
        );
      }
    } finally {
      setStartingLocationReminder(false);
    }
  }, [
    locationLatitude,
    locationLongitude,
    startingLocationReminder,
    triggerToggleHaptic,
  ]);

  const handleRefreshLocation = useCallback(async () => {
    if (refreshingLocation) {
      return;
    }

    setRefreshingLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'إذن الموقع',
          'يرجى السماح بالوصول إلى الموقع لحساب مواقيت الصلاة بدقة.'
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const { latitude, longitude } = position.coords;
      let locationLabel = locationCity;

      try {
        const places = await Location.reverseGeocodeAsync({
          latitude,
          longitude,
        });
        const first = places[0];
        const parts = [first?.city ?? first?.subregion, first?.country].filter(
          Boolean
        );
        if (parts.length > 0) {
          locationLabel = parts.join('، ');
        }
      } catch {
        // Keep previous label if reverse geocoding is unavailable
      }

      setSetting('locationCity', locationLabel);
      setSetting('locationLatitude', String(latitude));
      setSetting('locationLongitude', String(longitude));
    } catch {
      Alert.alert('تنبيه', 'تعذر تحديث الموقع الحالي الآن.');
    } finally {
      setRefreshingLocation(false);
    }
  }, [locationCity, refreshingLocation, setSetting]);

  const saveNewLocation = useCallback(
    async (rawName: string, latitude: number, longitude: number) => {
      const trimmed = rawName.trim();
      if (trimmed.length === 0) {
        Alert.alert('تنبيه', 'يرجى إدخال اسم الموقع.');
        return;
      }

      try {
        await NotificationService.addLocationAndSync(
          trimmed,
          latitude,
          longitude,
          200
        );
        refreshAddresses();
        const active = await NotificationService.isLocationTrackingActive();
        setLocationReminderActive(active);
      } catch {
        Alert.alert('خطأ', 'تعذر حفظ الموقع وتفعيل التذكير الجغرافي.');
      }
    },
    [refreshAddresses]
  );

  const handleAddCurrentLocation = useCallback(async () => {
    if (addingLocation) {
      return;
    }

    triggerToggleHaptic();

    if (Platform.OS === 'web') {
      Alert.alert(
        'غير مدعوم',
        'تذكيرات الموقع الجغرافي غير مدعومة على المتصفح.'
      );
      return;
    }

    setAddingLocation(true);
    try {
      const granted =
        await NotificationService.requestLocationPermissionsAsync(true);
      if (!granted) {
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = position.coords;

      if (Platform.OS === 'ios') {
        Alert.prompt(
          'إضافة موقع تذكير',
          'أدخل اسماً لهذا الموقع (مثل: المسجد، المنزل، العمل)',
          [
            { text: 'إلغاء', style: 'cancel' },
            {
              text: 'حفظ',
              onPress: (inputName?: string) => {
                void saveNewLocation(inputName ?? '', latitude, longitude);
              },
            },
          ],
          'plain-text',
          '',
          'default'
        );
      } else {
        setAddressNameDraft('');
        setAddressNameError(null);
        setPendingCoords({ latitude, longitude });
      }
    } catch {
      Alert.alert(
        'تعذر تحديد الموقع',
        'تعذر الحصول على موقعك الحالي الآن. يرجى التأكد من تفعيل خدمة الموقع والمحاولة مرة أخرى.'
      );
    } finally {
      setAddingLocation(false);
    }
  }, [addingLocation, saveNewLocation, triggerToggleHaptic]);

  const handleConfirmAndroidAddressName = useCallback(() => {
    if (!pendingCoords) {
      return;
    }

    const trimmed = addressNameDraft.trim();
    if (trimmed.length === 0) {
      setAddressNameError('يرجى إدخال اسم الموقع');
      return;
    }

    const coords = pendingCoords;
    setPendingCoords(null);
    setAddressNameDraft('');
    setAddressNameError(null);
    void saveNewLocation(trimmed, coords.latitude, coords.longitude);
  }, [addressNameDraft, pendingCoords, saveNewLocation]);

  const handleDeleteAddress = useCallback(
    (item: AddressWithNotificationCount) => {
      Alert.alert('حذف الموقع', `هل تريد حذف موقع "${item.name}"؟`, [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              triggerToggleHaptic();
              await NotificationService.deleteLocationAndSync(item.address_id);
              refreshAddresses();
              if (selectedAddress?.address_id === item.address_id) {
                setSelectedAddress(null);
                setLinkedNotifications([]);
              }
              const active =
                await NotificationService.isLocationTrackingActive();
              setLocationReminderActive(active);
            })();
          },
        },
      ]);
    },
    [refreshAddresses, selectedAddress, triggerToggleHaptic]
  );

  const handlePressAddress = useCallback(
    (item: AddressWithNotificationCount) => {
      triggerToggleHaptic();
      try {
        setLinkedNotifications(getNotificationsForAddress(item.address_id));
      } catch {
        setLinkedNotifications([]);
      }
      setSelectedAddress(item);
    },
    [triggerToggleHaptic]
  );

  return (
    <View style={[styles.container, colorStyles.container]}>
      <Header
        title="الإعدادات"
        subtitle="تخصيص التذكيرات، الإشعارات، ومواقيت الصلاة"
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Appearance Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Palette size={20} weight="duotone" color={colors.primary} />
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              المظهر
            </Text>
          </View>
          <View style={[styles.cardGroup, colorStyles.cardGroup]}>
            <View style={styles.themeButtonsRow}>
              {THEME_OPTIONS.map((option) => {
                const isActive = themeMode === option.mode;
                const ThemeIcon = option.icon;
                return (
                  <TouchableOpacity
                    key={option.mode}
                    onPress={() => handleSelectThemeMode(option.mode)}
                    activeOpacity={0.8}
                    style={[
                      styles.themeButton,
                      colorStyles.themeButton,
                      isActive && colorStyles.themeButtonActive,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                  >
                    <ThemeIcon
                      size={18}
                      weight={isActive ? 'fill' : 'regular'}
                      color={isActive ? '#FFFFFF' : colors.text}
                    />
                    <Text
                      style={[
                        styles.themeButtonText,
                        colorStyles.themeButtonText,
                        isActive && colorStyles.themeButtonTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* Toggles Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Bell size={20} weight="duotone" color={colors.primary} />
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              التنبيهات والتفاعل
            </Text>
          </View>
          <View style={[styles.cardGroup, colorStyles.cardGroup]}>
            <View style={styles.row}>
              <View style={styles.rowLabelGroup}>
                <BellRinging
                  size={20}
                  weight="regular"
                  color={colors.textMuted}
                />
                <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                  تفعيل التذكيرات
                </Text>
              </View>
              <Switch
                value={remindersEnabled}
                onValueChange={(value) => {
                  void handleToggleReminders(value);
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.divider, colorStyles.divider]} />

            <View style={styles.row}>
              <View style={styles.rowLabelGroup}>
                <Vibrate size={20} weight="regular" color={colors.textMuted} />
                <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                  الاهتزاز
                </Text>
              </View>
              <Switch
                value={vibrationEnabled}
                onValueChange={handleToggleVibration}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.divider, colorStyles.divider]} />

            <View style={styles.row}>
              <View style={styles.rowLabelGroup}>
                <SpeakerHigh
                  size={20}
                  weight="regular"
                  color={colors.textMuted}
                />
                <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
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
              />
            </View>

            <View style={[styles.divider, colorStyles.divider]} />

            <TouchableOpacity
              onPress={() => void handleEnableLocationReminder()}
              activeOpacity={0.8}
              disabled={startingLocationReminder}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="تفعيل تذكير الموقع"
            >
              <View style={styles.rowLabelGroup}>
                <MapPin
                  size={20}
                  weight={locationReminderActive ? 'fill' : 'regular'}
                  color={
                    locationReminderActive ? colors.primary : colors.textMuted
                  }
                />
                <View style={styles.locationTextGroup}>
                  <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                    تفعيل تذكير الموقع
                  </Text>
                  <Text
                    style={[
                      styles.locationSubtext,
                      colorStyles.locationSubtext,
                    ]}
                  >
                    {locationReminderActive
                      ? 'مفعّل • تنبيه تلقائي عند دخول النطاق (٢٠٠ م)'
                      : 'تجربة التذكير الجغرافي عند الوصول للمسجد'}
                  </Text>
                </View>
              </View>
              {startingLocationReminder ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <View
                  style={[
                    styles.actionBadge,
                    locationReminderActive
                      ? colorStyles.actionBadgeActive
                      : colorStyles.actionBadge,
                  ]}
                >
                  <Text
                    style={[
                      styles.actionBadgeText,
                      locationReminderActive
                        ? colorStyles.actionBadgeTextActive
                        : colorStyles.actionBadgeText,
                    ]}
                  >
                    {locationReminderActive ? 'مفعّل' : 'تفعيل'}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Notification Management Link Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <SlidersHorizontal size={20} weight="duotone" color={colors.primary} />
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              إدارة الإشعارات
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerToggleHaptic();
              navigation.navigate('NotificationManagement');
            }}
            activeOpacity={0.8}
            style={[styles.locationCard, colorStyles.locationCard]}
            accessibilityRole="button"
            accessibilityLabel="إدارة التذكيرات المجدولة"
          >
            <View style={styles.locationRightGroup}>
              <View style={[styles.notifIconBox, colorStyles.notifIconBox]}>
                <BellRinging
                  size={20}
                  weight="duotone"
                  color={mode === 'dark' ? colors.primaryLight : colors.primary}
                />
              </View>
              <View style={styles.locationTextGroup}>
                <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                  إدارة التذكيرات المجدولة
                </Text>
                <Text
                  style={[styles.locationSubtext, colorStyles.locationSubtext]}
                >
                  {formatActiveRemindersSubtitle(activeRemindersCount)}
                </Text>
              </View>
            </View>
            <CaretLeft size={18} weight="bold" color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Reminder Times & Quiet Hours Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Clock size={20} weight="duotone" color={colors.primary} />
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              أوقات التذكير وساعات الهدوء
            </Text>
          </View>
          <View style={[styles.cardGroup, colorStyles.cardGroup]}>
            <TouchableOpacity
              onPress={() => handleOpenTimePicker('istigfar')}
              activeOpacity={0.75}
              style={styles.row}
              accessibilityRole="button"
            >
              <View style={styles.rowLabelGroup}>
                <Clock size={20} weight="regular" color={colors.textMuted} />
                <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                  تذكير الاستغفار
                </Text>
              </View>
              <View style={[styles.timePill, colorStyles.timePill]}>
                <Text style={[styles.timeText, colorStyles.timeText]}>
                  {istigfarReminderTime}
                </Text>
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, colorStyles.divider]} />

            <TouchableOpacity
              onPress={() => handleOpenTimePicker('salawat')}
              activeOpacity={0.75}
              style={styles.row}
              accessibilityRole="button"
            >
              <View style={styles.rowLabelGroup}>
                <HandsPraying
                  size={20}
                  weight="regular"
                  color={colors.textMuted}
                />
                <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                  الصلاة على النبي ﷺ
                </Text>
              </View>
              <View style={[styles.timePill, colorStyles.timePill]}>
                <Text style={[styles.timeText, colorStyles.timeText]}>
                  {salawatReminderTime}
                </Text>
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, colorStyles.divider]} />

            {/* Quiet Hours */}
            <View style={styles.quietHoursBlock}>
              <View style={styles.quietHoursToggleRow}>
                <View style={styles.rowLabelGroup}>
                  <Moon
                    size={20}
                    weight="duotone"
                    color={
                      isQuietHoursEnabled ? colors.primary : colors.textMuted
                    }
                  />
                  <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                    إيقاف الإشعارات ليلاً
                  </Text>
                </View>
                <Switch
                  value={isQuietHoursEnabled}
                  onValueChange={handleToggleQuietHours}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View
                style={[
                  styles.quietHoursGrid,
                  colorStyles.quietHoursGridBorder,
                  !isQuietHoursEnabled && styles.quietHoursDimmed,
                ]}
              >
                <TouchableOpacity
                  onPress={() => handleOpenTimePicker('quietStart')}
                  disabled={!isQuietHoursEnabled}
                  activeOpacity={0.75}
                  style={styles.quietHoursCol}
                  accessibilityRole="button"
                  accessibilityLabel={`بداية ساعات الهدوء: ${quietHoursStart}`}
                >
                  <Text
                    style={[
                      styles.quietHoursLabel,
                      colorStyles.locationSubtext,
                    ]}
                  >
                    من
                  </Text>
                  <View style={[styles.quietHoursTimeBox, colorStyles.timePill]}>
                    <Text style={[styles.timeText, colorStyles.timeText]}>
                      {quietHoursStart}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleOpenTimePicker('quietEnd')}
                  disabled={!isQuietHoursEnabled}
                  activeOpacity={0.75}
                  style={styles.quietHoursCol}
                  accessibilityRole="button"
                  accessibilityLabel={`نهاية ساعات الهدوء: ${quietHoursEnd}`}
                >
                  <Text
                    style={[
                      styles.quietHoursLabel,
                      colorStyles.locationSubtext,
                    ]}
                  >
                    إلى
                  </Text>
                  <View style={[styles.quietHoursTimeBox, colorStyles.timePill]}>
                    <Text style={[styles.timeText, colorStyles.timeText]}>
                      {quietHoursEnd}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>

        {/* Location Setting for Prayer Times */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <MapPin size={20} weight="duotone" color={colors.primary} />
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              مواقيت الصلاة
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => void handleRefreshLocation()}
            activeOpacity={0.8}
            style={[styles.locationCard, colorStyles.locationCard]}
            accessibilityRole="button"
            accessibilityLabel="تحديث الموقع الحالي"
          >
            <View style={styles.locationRightGroup}>
              <MapPin size={20} weight="regular" color={colors.textMuted} />
              <View style={styles.locationTextGroup}>
                <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                  الموقع الحالي
                </Text>
                <Text
                  style={[styles.locationSubtext, colorStyles.locationSubtext]}
                >
                  {locationCity}
                </Text>
              </View>
            </View>
            {refreshingLocation ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <CaretLeft size={18} weight="bold" color={colors.textMuted} />
            )}
          </TouchableOpacity>
        </View>

        {/* About Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Info size={20} weight="duotone" color={colors.primary} />
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              عن التطبيق
            </Text>
          </View>
          <View style={[styles.aboutCard, colorStyles.aboutCard]}>
            <View style={styles.aboutHeaderRow}>
              <Text style={[styles.aboutAppName, colorStyles.aboutAppName]}>
                تطبيق ذكر
              </Text>
              <Text style={[styles.aboutVersion, colorStyles.aboutVersion]}>
                الإصدار ١.٠.٠
              </Text>
            </View>
            <Text
              style={[styles.aboutDescription, colorStyles.aboutDescription]}
            >
              رفيقك اليومي الهادئ للأذكار الصحيحة، الاستغفار، ومتابعة مواقيت
              الصلاة.
            </Text>
          </View>
        </View>

        {/* Reminder Locations Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <MapPin size={20} weight="duotone" color={colors.primary} />
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              أماكن التذكير
            </Text>
          </View>

          <View style={[styles.cardGroup, colorStyles.cardGroup]}>
            {addresses.length === 0 ? (
              <View style={styles.emptyAddressesBox}>
                <Text
                  style={[
                    styles.emptyAddressesText,
                    colorStyles.locationSubtext,
                  ]}
                >
                  لا توجد أماكن محفوظة للتذكير بعد
                </Text>
              </View>
            ) : (
              <ScrollView
                nestedScrollEnabled
                style={styles.addressesScroll}
                showsVerticalScrollIndicator={false}
              >
                {addresses.map((item, index) => (
                  <React.Fragment key={item.address_id}>
                    {index > 0 ? (
                      <View style={[styles.divider, colorStyles.divider]} />
                    ) : null}
                    <TouchableOpacity
                      onPress={() => handlePressAddress(item)}
                      activeOpacity={0.75}
                      style={styles.addressRow}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.name}، ${toArabicDigits(item.notificationCount)} تذكيرات مرتبطة`}
                    >
                      <View style={styles.addressInfoGroup}>
                        <View
                          style={[styles.notifIconBox, colorStyles.notifIconBox]}
                        >
                          <MapPin
                            size={18}
                            weight="duotone"
                            color={
                              mode === 'dark'
                                ? colors.primaryLight
                                : colors.primary
                            }
                          />
                        </View>
                        <View style={styles.locationTextGroup}>
                          <Text
                            style={[styles.rowLabel, colorStyles.rowLabel]}
                            numberOfLines={1}
                          >
                            {item.name}
                          </Text>
                          <Text
                            style={[
                              styles.locationSubtext,
                              colorStyles.locationSubtext,
                            ]}
                          >
                            {`${toArabicDigits(item.notificationCount)} تذكيرات مرتبطة`}
                          </Text>
                        </View>
                      </View>

                      <TouchableOpacity
                        onPress={() => handleDeleteAddress(item)}
                        hitSlop={8}
                        style={[
                          styles.deleteAddressBtn,
                          colorStyles.deleteAddressBtn,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`حذف موقع ${item.name}`}
                      >
                        <Trash size={18} weight="regular" color={colors.danger} />
                      </TouchableOpacity>
                    </TouchableOpacity>
                  </React.Fragment>
                ))}
              </ScrollView>
            )}
          </View>

          <TouchableOpacity
            onPress={() => void handleAddCurrentLocation()}
            activeOpacity={0.85}
            disabled={addingLocation}
            style={[
              styles.addLocationButton,
              colorStyles.addLocationButton,
              addingLocation && styles.addLocationButtonDisabled,
            ]}
            accessibilityRole="button"
            accessibilityLabel="إضافة موقع حالي"
          >
            {addingLocation ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Plus size={18} weight="bold" color="#FFFFFF" />
                <Text style={styles.addLocationButtonText}>
                  إضافة موقع حالي
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Developer Tools Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Wrench size={20} weight="duotone" color={colors.primary} />
            <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
              أدوات المطور
            </Text>
          </View>
          <View style={[styles.cardGroup, colorStyles.cardGroup]}>
            <TouchableOpacity
              onPress={() => void handleTestImmediateNotification()}
              activeOpacity={0.75}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="إشعار تجريبي (فوري)"
            >
              <View style={styles.rowLabelGroup}>
                <PaperPlaneTilt
                  size={20}
                  weight="duotone"
                  color={colors.primary}
                />
                <View style={styles.locationTextGroup}>
                  <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                    إشعار تجريبي (فوري)
                  </Text>
                  <Text
                    style={[
                      styles.locationSubtext,
                      colorStyles.locationSubtext,
                    ]}
                  >
                    إرسال إشعار فوري مع أزرار التفاعل
                  </Text>
                </View>
              </View>
              <View style={[styles.timePill, colorStyles.timePill]}>
                <Text style={[styles.devBadgeText, colorStyles.timeText]}>
                  تجربة
                </Text>
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, colorStyles.divider]} />

            <TouchableOpacity
              onPress={() => void handleTestDelayedNotification()}
              activeOpacity={0.75}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="إشعار تجريبي (بعد دقيقة)"
            >
              <View style={styles.rowLabelGroup}>
                <Timer size={20} weight="duotone" color={colors.primary} />
                <View style={styles.locationTextGroup}>
                  <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                    إشعار تجريبي (بعد دقيقة)
                  </Text>
                  <Text
                    style={[
                      styles.locationSubtext,
                      colorStyles.locationSubtext,
                    ]}
                  >
                    جدولة إشعار محلي بعد ٦٠ ثانية
                  </Text>
                </View>
              </View>
              <View style={[styles.timePill, colorStyles.timePill]}>
                <Text style={[styles.devBadgeText, colorStyles.timeText]}>
                  ٦٠ ث
                </Text>
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, colorStyles.divider]} />

            <TouchableOpacity
              onPress={() => void handleSimulateGeofenceEntry()}
              activeOpacity={0.75}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="اختبار الموقع (محاكاة الدخول)"
            >
              <View style={styles.rowLabelGroup}>
                <NavigationArrow
                  size={20}
                  weight="duotone"
                  color={colors.primary}
                />
                <View style={styles.locationTextGroup}>
                  <Text style={[styles.rowLabel, colorStyles.rowLabel]}>
                    اختبار الموقع (محاكاة الدخول)
                  </Text>
                  <Text
                    style={[
                      styles.locationSubtext,
                      colorStyles.locationSubtext,
                    ]}
                  >
                    اختبار ربط قاعدة البيانات وإشعار أول موقع محفوظ
                  </Text>
                </View>
              </View>
              <View style={[styles.timePill, colorStyles.timePill]}>
                <Text style={[styles.devBadgeText, colorStyles.timeText]}>
                  محاكاة
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Native Android Time Picker */}
      {Platform.OS === 'android' && editingTarget !== null ? (
        <DateTimePicker
          value={draftDate}
          mode="time"
          is24Hour
          display="default"
          onChange={handleTimePickerChange}
        />
      ) : null}

      {/* iOS (and Web fallback) Time Picker Modal */}
      <Modal
        visible={Platform.OS !== 'android' && editingTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingTarget(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setEditingTarget(null)}
        >
          <Pressable
            style={[styles.modalCard, colorStyles.modalCard]}
            onPress={() => undefined}
          >
            <Text style={[styles.modalTitle, colorStyles.modalTitle]}>
              {getTimeModalTitle(editingTarget)}
            </Text>

            <Text style={[styles.modalDraftTime, colorStyles.modalDraftTime]}>
              {formatTimeParts(draftDate.getHours(), draftDate.getMinutes())}
            </Text>

            {Platform.OS === 'ios' ? (
              <View style={styles.iosPickerContainer}>
                <DateTimePicker
                  value={draftDate}
                  mode="time"
                  display="spinner"
                  themeVariant={mode}
                  onChange={handleTimePickerChange}
                  style={styles.iosTimePicker}
                />
              </View>
            ) : (
              <View style={styles.webStepperRow}>
                <TouchableOpacity
                  onPress={() => handleStepWebMinutes(-1)}
                  style={[styles.stepButton, colorStyles.stepButton]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[styles.stepButtonText, colorStyles.stepButtonText]}
                  >
                    - ١ د
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleStepWebMinutes(-60)}
                  style={[styles.stepButton, colorStyles.stepButton]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[styles.stepButtonText, colorStyles.stepButtonText]}
                  >
                    - ١ س
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleStepWebMinutes(60)}
                  style={[styles.stepButton, colorStyles.stepButton]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[styles.stepButtonText, colorStyles.stepButtonText]}
                  >
                    + ١ س
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleStepWebMinutes(1)}
                  style={[styles.stepButton, colorStyles.stepButton]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[styles.stepButtonText, colorStyles.stepButtonText]}
                  >
                    + ١ د
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setEditingTarget(null)}
                style={[styles.modalCancelBtn, colorStyles.modalCancelBtn]}
                accessibilityRole="button"
              >
                <Text
                  style={[styles.modalCancelText, colorStyles.modalCancelText]}
                >
                  إلغاء
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSaveTime}
                style={[styles.modalSaveBtn, colorStyles.modalSaveBtn]}
                accessibilityRole="button"
              >
                <Text style={[styles.modalSaveText, colorStyles.modalSaveText]}>
                  حفظ
                </Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Android Address Name Modal */}
      <Modal
        visible={pendingCoords !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingCoords(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setPendingCoords(null)}
        >
          <Pressable
            style={[styles.modalCard, colorStyles.modalCard]}
            onPress={() => undefined}
          >
            <Text style={[styles.modalTitle, colorStyles.modalTitle]}>
              إضافة موقع تذكير
            </Text>
            <Text
              style={[
                styles.modalSubtitle,
                colorStyles.locationSubtext,
              ]}
            >
              أدخل اسماً لهذا الموقع (مثل: المسجد، المنزل، العمل)
            </Text>

            <TextInput
              value={addressNameDraft}
              onChangeText={(value) => {
                setAddressNameDraft(value);
                if (addressNameError && value.trim().length > 0) {
                  setAddressNameError(null);
                }
              }}
              placeholder="مثال: المسجد القريب"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.addressInput,
                colorStyles.addressInput,
                addressNameError ? colorStyles.addressInputError : null,
              ]}
              textAlign="right"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleConfirmAndroidAddressName}
              accessibilityLabel="اسم الموقع"
            />
            {addressNameError ? (
              <Text style={[styles.inputErrorText, colorStyles.inputErrorText]}>
                {addressNameError}
              </Text>
            ) : null}

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setPendingCoords(null)}
                style={[styles.modalCancelBtn, colorStyles.modalCancelBtn]}
                accessibilityRole="button"
              >
                <Text
                  style={[styles.modalCancelText, colorStyles.modalCancelText]}
                >
                  إلغاء
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleConfirmAndroidAddressName}
                style={[styles.modalSaveBtn, colorStyles.modalSaveBtn]}
                accessibilityRole="button"
              >
                <Text style={[styles.modalSaveText, colorStyles.modalSaveText]}>
                  حفظ
                </Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Linked Notifications Modal */}
      <Modal
        visible={selectedAddress !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedAddress(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSelectedAddress(null)}
        >
          <Pressable
            style={[styles.modalCard, colorStyles.modalCard]}
            onPress={() => undefined}
          >
            <View style={styles.linkedModalHeader}>
              <Text
                style={[styles.modalTitle, colorStyles.modalTitle]}
                numberOfLines={1}
              >
                {selectedAddress?.name ?? ''}
              </Text>
              <TouchableOpacity
                onPress={() => setSelectedAddress(null)}
                style={[styles.modalCloseBtn, colorStyles.modalCancelBtn]}
                accessibilityRole="button"
                accessibilityLabel="إغلاق"
              >
                <X size={16} weight="bold" color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            {linkedNotifications.length === 0 ? (
              <View style={styles.emptyLinkedBox}>
                <Text
                  style={[
                    styles.emptyAddressesText,
                    colorStyles.locationSubtext,
                  ]}
                >
                  لا توجد تذكيرات مرتبطة بهذا الموقع بعد
                </Text>
              </View>
            ) : (
              <ScrollView
                style={styles.linkedListScroll}
                showsVerticalScrollIndicator={false}
              >
                {linkedNotifications.map((notif, index) => (
                  <View
                    key={notif.notification_id}
                    style={[
                      styles.linkedNotifItem,
                      colorStyles.linkedNotifItem,
                      index > 0 && styles.linkedNotifItemSpacing,
                    ]}
                  >
                    <Text
                      style={[
                        styles.linkedNotifText,
                        colorStyles.rowLabel,
                      ]}
                    >
                      {notif.text?.trim() || 'ذكر مرتبط'}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setSelectedAddress(null)}
                style={[styles.modalCancelBtn, colorStyles.modalCancelBtn]}
                accessibilityRole="button"
              >
                <Text
                  style={[styles.modalCancelText, colorStyles.modalCancelText]}
                >
                  إغلاق
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  triggerToggleHaptic();
                  Alert.alert(
                    'ربط ذكر',
                    'سيتم تفعيل ربط الأذكار بالمواقع قريباً إن شاء الله.'
                  );
                }}
                style={[
                  styles.modalSaveBtn,
                  styles.linkZikrBtn,
                  colorStyles.modalSaveBtn,
                ]}
                accessibilityRole="button"
                accessibilityLabel="ربط ذكر"
              >
                <Plus size={16} weight="bold" color="#FFFFFF" />
                <Text style={[styles.modalSaveText, colorStyles.modalSaveText]}>
                  ربط ذكر
                </Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export default SettingsScreen;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const surfaceMuted = isDark ? '#1A2B23' : PALETTE_SURFACE_MUTED;
  const primaryContainer = isDark ? '#172C22' : PALETTE_PRIMARY_CONTAINER;
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;

  return StyleSheet.create({
    container: {
      backgroundColor: colors.background,
    },
    notifIconBox: {
      backgroundColor: primaryContainer,
    },
    quietHoursGridBorder: {
      borderTopColor: colors.border,
    },
    sectionHeading: {
      color: colors.textMuted,
    },
    cardGroup: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    themeButton: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    themeButtonActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    themeButtonText: {
      color: colors.text,
    },
    themeButtonTextActive: {
      color: '#FFFFFF',
    },
    rowLabel: {
      color: colors.text,
    },
    divider: {
      backgroundColor: colors.border,
    },
    timePill: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    timeText: {
      color: accentPrimary,
    },
    actionBadge: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    actionBadgeActive: {
      backgroundColor: surfaceMuted,
      borderColor: colors.primary,
    },
    actionBadgeText: {
      color: '#FFFFFF',
    },
    actionBadgeTextActive: {
      color: accentPrimary,
    },
    locationCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    locationSubtext: {
      color: colors.textMuted,
    },
    aboutCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    aboutAppName: {
      color: accentPrimary,
    },
    aboutVersion: {
      color: colors.textMuted,
    },
    aboutDescription: {
      color: colors.textMuted,
    },
    modalCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    modalTitle: {
      color: colors.text,
    },
    stepButton: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    stepButtonText: {
      color: accentPrimary,
    },
    modalDraftTime: {
      color: accentPrimary,
    },
    modalCancelBtn: {
      backgroundColor: surfaceMuted,
    },
    modalCancelText: {
      color: colors.text,
    },
    modalSaveBtn: {
      backgroundColor: colors.primary,
    },
    modalSaveText: {
      color: '#FFFFFF',
    },
    addLocationButton: {
      backgroundColor: colors.primary,
      shadowColor: colors.primary,
    },
    deleteAddressBtn: {
      backgroundColor: isDark ? '#2B1618' : '#FEF2F2',
    },
    addressInput: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
      color: colors.text,
    },
    addressInputError: {
      borderColor: colors.danger,
    },
    inputErrorText: {
      color: colors.danger,
    },
    linkedNotifItem: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
  });
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 20,
  },
  section: {
    gap: 8,
  },
  sectionHeaderRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeading: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 17,
    lineHeight: 24,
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
  themeButtonsRow: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 10,
    padding: 12,
  },
  themeButton: {
    flex: 1,
    direction: 'rtl',
    flexDirection: 'row',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeButtonText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 15,
    writingDirection: 'rtl',
  },
  row: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  rowLabelGroup: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  rowLabel: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  timePill: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  timeText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  devBadgeText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 12,
    writingDirection: 'rtl',
  },
  actionBadge: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  actionBadgeText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 13,
    writingDirection: 'rtl',
  },
  locationCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  locationRightGroup: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  locationTextGroup: {
    flex: 1,
    gap: 2,
  },
  locationSubtext: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  aboutCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 6,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  aboutHeaderRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  aboutAppName: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 17,
    writingDirection: 'rtl',
  },
  aboutVersion: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
  aboutDescription: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 20,
    padding: 20,
    gap: 16,
    borderWidth: 1,
  },
  modalTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 18,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  iosPickerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iosTimePicker: {
    width: '100%',
    height: 180,
  },
  webStepperRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  stepButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  stepButtonText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 13,
    writingDirection: 'rtl',
  },
  modalDraftTime: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  modalActions: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  modalCancelText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 15,
    writingDirection: 'rtl',
  },
  modalSaveBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  modalSaveText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 15,
    writingDirection: 'rtl',
  },
  notifIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  quietHoursBlock: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  quietHoursToggleRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  quietHoursGrid: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  quietHoursDimmed: {
    opacity: 0.5,
  },
  quietHoursCol: {
    flex: 1,
    gap: 4,
  },
  quietHoursLabel: {
    fontFamily: fontFamilies.cairoMedium,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  quietHoursTimeBox: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  addressesScroll: {
    maxHeight: 260,
  },
  emptyAddressesBox: {
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyAddressesText: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  addressRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  addressInfoGroup: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  deleteAddressBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  addLocationButton: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 2,
  },
  addLocationButtonDisabled: {
    opacity: 0.7,
  },
  addLocationButtonText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 15,
    color: '#FFFFFF',
    writingDirection: 'rtl',
  },
  modalSubtitle: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  addressInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 15,
    writingDirection: 'rtl',
  },
  inputErrorText: {
    fontFamily: fontFamilies.cairoMedium,
    fontSize: 12,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  linkedModalHeader: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyLinkedBox: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkedListScroll: {
    maxHeight: 220,
  },
  linkedNotifItem: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  linkedNotifItemSpacing: {
    marginTop: 8,
  },
  linkedNotifText: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 15,
    lineHeight: 24,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  linkZikrBtn: {
    direction: 'rtl',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
});
