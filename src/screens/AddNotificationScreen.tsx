import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import {
  BellRinging,
  CalendarBlank,
  CaretDown,
  Check,
  Clock,
  MagnifyingGlass,
  MapPin,
  Plus,
  Repeat,
  X,
} from 'phosphor-react-native';
import AddressMapFormModal, {
  type AddressFormValues,
} from '../components/AddressMapFormModal';
import DateTimeSelector from '../components/DateTimeSelector';
import Header from '../components/Header';
import { db } from '../db/database';
import type { SettingsStackParamList } from '../navigation/types';
import {
  getAllAddresses,
  linkNotificationToAddress,
  type Address,
} from '../services/LocationDB';
import { NotificationService } from '../services/NotificationService';
import { useSettings } from '../store/useSettings';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

type NotificationCategory = 'periodic' | 'specific' | 'location';
type PeriodicMode = 'interval' | 'daily';
type IntervalUnit = 'minutes' | 'hours';

interface AzkarRow {
  azkar_id: number;
  name: string | null;
  content: string | null;
}

const NOTIFICATION_TYPE_CODES: Record<NotificationCategory, number> = {
  periodic: 1,
  specific: 2,
  location: 3,
};

const INTERVAL_PRESETS: ReadonlyArray<{
  value: string;
  unit: IntervalUnit;
  label: string;
}> = [
  { value: '15', unit: 'minutes', label: 'كل ١٥ د' },
  { value: '30', unit: 'minutes', label: 'كل ٣٠ د' },
  { value: '1', unit: 'hours', label: 'كل ساعة' },
  { value: '3', unit: 'hours', label: 'كل ٣ ساعات' },
];

function createDefaultFutureDateTime(): Date {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setSeconds(0, 0);
  return date;
}

function createDefaultDailyTime(): Date {
  const date = new Date();
  date.setHours(5, 0, 0, 0);
  return date;
}

export function AddNotificationScreen() {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const navigation =
    useNavigation<NativeStackNavigationProp<SettingsStackParamList>>();
  const hapticsEnabled = useSettings((state) => state.haptics === 'true');

  const [azkarList, setAzkarList] = useState<AzkarRow[]>([]);
  const [selectedZikr, setSelectedZikr] = useState<AzkarRow | null>(null);
  const [zikrPickerVisible, setZikrPickerVisible] = useState<boolean>(false);
  const [zikrSearchQuery, setZikrSearchQuery] = useState<string>('');

  const [notificationCategory, setNotificationCategory] =
    useState<NotificationCategory>('periodic');
  const [periodicMode, setPeriodicMode] = useState<PeriodicMode>('daily');
  const [intervalValue, setIntervalValue] = useState<string>('30');
  const [intervalUnit, setIntervalUnit] = useState<IntervalUnit>('minutes');
  const [dailyTime, setDailyTime] = useState<Date>(createDefaultDailyTime);
  const [specificDateTime, setSpecificDateTime] = useState<Date>(
    createDefaultFutureDateTime
  );
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [selectedAddressIds, setSelectedAddressIds] = useState<number[]>([]);
  const [addressFormVisible, setAddressFormVisible] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const refreshSavedAddresses = useCallback(() => {
    try {
      setSavedAddresses(getAllAddresses());
    } catch {
      setSavedAddresses([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshSavedAddresses();
    }, [refreshSavedAddresses])
  );

  useEffect(() => {
    try {
      const rows = db.getAllSync<AzkarRow>(
        `SELECT a.azkar_id, a.name, d.content
         FROM azkar a
         LEFT JOIN azkar_description d
           ON a.azkar_id = d.azkar_id AND d.language = 0
         ORDER BY a.azkar_id ASC`
      );
      setAzkarList(rows);
      if (rows.length > 0) {
        setSelectedZikr(rows[0]);
      }
    } catch {
      setAzkarList([]);
    }
  }, []);

  const filteredAzkar = useMemo(() => {
    const query = zikrSearchQuery.trim();
    if (query.length === 0) {
      return azkarList;
    }
    return azkarList.filter((item) => {
      const nameMatch = item.name?.includes(query) ?? false;
      const contentMatch = item.content?.includes(query) ?? false;
      return nameMatch || contentMatch;
    });
  }, [azkarList, zikrSearchQuery]);

  const surfaceMuted = isDark ? '#1A2B23' : '#F4F0E8';
  const primaryContainer = isDark ? '#172C22' : '#E6F0EA';
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;

  const triggerHaptic = useCallback(() => {
    if (hapticsEnabled) {
      void Haptics.selectionAsync();
    }
  }, [hapticsEnabled]);

  const toggleAddressSelection = useCallback(
    (addressId: number) => {
      triggerHaptic();
      setSelectedAddressIds((prev) =>
        prev.includes(addressId)
          ? prev.filter((id) => id !== addressId)
          : [...prev, addressId]
      );
    },
    [triggerHaptic]
  );

  const handleSaveNewAddress = useCallback(
    async (values: AddressFormValues) => {
      try {
        const newAddressId = await NotificationService.addLocationAndSync(
          values.name,
          values.latitude,
          values.longitude,
          values.radius
        );

        if (Platform.OS !== 'web') {
          const granted =
            await NotificationService.requestLocationPermissionsAsync(true);
          if (granted) {
            await NotificationService.syncGeofences();
          }
        }

        refreshSavedAddresses();
        setSelectedAddressIds((prev) =>
          prev.includes(newAddressId) ? prev : [...prev, newAddressId]
        );
        setAddressFormVisible(false);
      } catch {
        Alert.alert('خطأ', 'تعذر حفظ العنوان الجديد.');
      }
    },
    [refreshSavedAddresses]
  );

  const handleSave = useCallback(async () => {
    if (saving) {
      return;
    }

    if (!selectedZikr) {
      Alert.alert('تنبيه', 'يرجى اختيار ذكر من القائمة أولاً.');
      return;
    }

    let intervalSeconds = 0;
    if (notificationCategory === 'periodic' && periodicMode === 'interval') {
      const parsed = Number.parseInt(intervalValue.trim(), 10);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        Alert.alert('تنبيه', 'يرجى إدخال قيمة صحيحة للفترة الزمنية.');
        return;
      }
      intervalSeconds = intervalUnit === 'hours' ? parsed * 3600 : parsed * 60;
    }

    if (
      notificationCategory === 'specific' &&
      specificDateTime.getTime() <= Date.now()
    ) {
      Alert.alert('تنبيه', 'يرجى اختيار تاريخ ووقت في المستقبل.');
      return;
    }

    triggerHaptic();
    setSaving(true);

    try {
      if (notificationCategory !== 'location' && Platform.OS !== 'web') {
        const ready = await NotificationService.prepareLocalNotificationAsync();
        if (!ready) {
          return;
        }
      }

      const notificationTypeCode =
        NOTIFICATION_TYPE_CODES[notificationCategory];

      const insertResult = db.runSync(
        'INSERT INTO notification (azkar_id, notification_type, status) VALUES (?, ?, 1)',
        [selectedZikr.azkar_id, notificationTypeCode]
      );
      const notificationId = insertResult.lastInsertRowId;

      const zikrTitle = selectedZikr.name?.trim() || 'تذكير بذكر الله';
      const zikrBody =
        selectedZikr.content?.trim() || 'رطّب لسانك بذكر الله.';
      const scheduleIdentifier = `notif_${notificationId}`;

      if (notificationCategory === 'periodic') {
        const scheduledId =
          periodicMode === 'interval'
            ? await NotificationService.scheduleNotification({
                id: scheduleIdentifier,
                title: zikrTitle,
                body: zikrBody,
                type: 'interval',
                trigger: {
                  seconds: intervalSeconds,
                  repeats: true,
                },
                data: { notificationId, azkarId: selectedZikr.azkar_id },
              })
            : await NotificationService.scheduleNotification({
                id: scheduleIdentifier,
                title: zikrTitle,
                body: zikrBody,
                type: 'time',
                trigger: {
                  hour: dailyTime.getHours(),
                  minute: dailyTime.getMinutes(),
                  repeats: true,
                },
                data: { notificationId, azkarId: selectedZikr.azkar_id },
              });

        if (!scheduledId && Platform.OS !== 'web') {
          db.runSync('DELETE FROM notification WHERE notification_id = ?', [
            notificationId,
          ]);
          Alert.alert('خطأ', 'تعذر جدولة التذكير على الجهاز.');
          return;
        }
      } else if (notificationCategory === 'specific') {
        const scheduledId = await NotificationService.scheduleNotification({
          id: scheduleIdentifier,
          title: zikrTitle,
          body: zikrBody,
          type: 'time',
          trigger: specificDateTime,
          data: { notificationId, azkarId: selectedZikr.azkar_id },
        });

        if (!scheduledId && Platform.OS !== 'web') {
          db.runSync('DELETE FROM notification WHERE notification_id = ?', [
            notificationId,
          ]);
          Alert.alert('خطأ', 'تعذر جدولة التذكير المحدد.');
          return;
        }
      } else if (notificationCategory === 'location') {
        for (const addressId of selectedAddressIds) {
          linkNotificationToAddress(addressId, notificationId);
        }
        await NotificationService.syncGeofences();
      }

      navigation.goBack();
    } catch {
      Alert.alert('خطأ', 'حدث خطأ أثناء حفظ التذكير.');
    } finally {
      setSaving(false);
    }
  }, [
    dailyTime,
    intervalUnit,
    intervalValue,
    navigation,
    notificationCategory,
    periodicMode,
    saving,
    selectedAddressIds,
    selectedZikr,
    specificDateTime,
    triggerHaptic,
  ]);

  const renderZikrItem = useCallback(
    ({ item }: ListRenderItemInfo<AzkarRow>) => {
      const isSelected = selectedZikr?.azkar_id === item.azkar_id;
      const titleText = item.name?.trim() || `ذكر رقم ${toArabicDigits(item.azkar_id)}`;
      const contentText = item.content?.trim() ?? '';

      return (
        <TouchableOpacity
          onPress={() => {
            triggerHaptic();
            setSelectedZikr(item);
            setZikrPickerVisible(false);
          }}
          activeOpacity={0.75}
          style={[
            styles.zikrOptionRow,
            {
              backgroundColor: isSelected ? primaryContainer : colors.card,
              borderColor: isSelected ? colors.primary : colors.border,
            },
          ]}
          accessibilityRole="button"
          accessibilityState={{ selected: isSelected }}
        >
          <View style={styles.zikrOptionTextWrap}>
            <Text
              style={[
                styles.zikrOptionTitle,
                { color: isSelected ? accentPrimary : colors.text },
              ]}
              numberOfLines={1}
            >
              {titleText}
            </Text>
            {contentText.length > 0 ? (
              <Text
                style={[styles.zikrOptionContent, { color: colors.textMuted }]}
                numberOfLines={2}
              >
                {contentText}
              </Text>
            ) : null}
          </View>
          {isSelected ? (
            <Check size={18} weight="bold" color={accentPrimary} />
          ) : null}
        </TouchableOpacity>
      );
    },
    [
      accentPrimary,
      colors.card,
      colors.border,
      colors.primary,
      colors.text,
      colors.textMuted,
      primaryContainer,
      selectedZikr?.azkar_id,
      triggerHaptic,
    ]
  );

  const selectedZikrDisplay = selectedZikr
    ? selectedZikr.name?.trim() ||
      selectedZikr.content?.trim() ||
      `ذكر رقم ${toArabicDigits(selectedZikr.azkar_id)}`
    : 'اختر الذكر';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Header
        title="إضافة تذكير جديد"
        subtitle="اختر الذكر ووقت أو نوع التنبيه المناسب"
        showBack
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Select Zikr Card */}
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
              الذكر المطلوب
            </Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic();
                setZikrPickerVisible(true);
              }}
              activeOpacity={0.8}
              style={[
                styles.card,
                styles.selectButton,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`اختر الذكر: ${selectedZikrDisplay}`}
            >
              <View style={styles.selectButtonContent}>
                <Text
                  style={[styles.selectButtonTitle, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {selectedZikrDisplay}
                </Text>
                {selectedZikr?.content ? (
                  <Text
                    style={[
                      styles.selectButtonSubtitle,
                      { color: colors.textMuted },
                    ]}
                    numberOfLines={2}
                  >
                    {selectedZikr.content}
                  </Text>
                ) : null}
              </View>
              <CaretDown size={18} weight="bold" color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Notification Type Selector */}
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
              نوع التذكير
            </Text>
            <View
              style={[
                styles.card,
                styles.segmentContainer,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              {(
                [
                  { key: 'periodic', label: 'دوري', icon: Repeat },
                  { key: 'specific', label: 'محدد', icon: CalendarBlank },
                  { key: 'location', label: 'مكان', icon: MapPin },
                ] as const
              ).map((option) => {
                const isActive = notificationCategory === option.key;
                const IconComp = option.icon;
                return (
                  <TouchableOpacity
                    key={option.key}
                    onPress={() => {
                      triggerHaptic();
                      setNotificationCategory(option.key);
                    }}
                    activeOpacity={0.8}
                    style={[
                      styles.segmentButton,
                      {
                        backgroundColor: isActive
                          ? colors.primary
                          : surfaceMuted,
                        borderColor: isActive
                          ? colors.primary
                          : colors.border,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                  >
                    <IconComp
                      size={17}
                      weight={isActive ? 'fill' : 'regular'}
                      color={isActive ? '#FFFFFF' : colors.text}
                    />
                    <Text
                      style={[
                        styles.segmentText,
                        { color: isActive ? '#FFFFFF' : colors.text },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Conditional Schedule Inputs */}
          {notificationCategory === 'periodic' ? (
            <View
              style={[
                styles.card,
                styles.detailsCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                إعدادات التكرار الدوري
              </Text>

              <View style={styles.subSegmentRow}>
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic();
                    setPeriodicMode('daily');
                  }}
                  activeOpacity={0.8}
                  style={[
                    styles.subSegmentBtn,
                    {
                      backgroundColor:
                        periodicMode === 'daily'
                          ? primaryContainer
                          : surfaceMuted,
                      borderColor:
                        periodicMode === 'daily'
                          ? colors.primary
                          : colors.border,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: periodicMode === 'daily' }}
                >
                  <Clock
                    size={16}
                    weight="duotone"
                    color={
                      periodicMode === 'daily'
                        ? accentPrimary
                        : colors.textMuted
                    }
                  />
                  <Text
                    style={[
                      styles.subSegmentText,
                      {
                        color:
                          periodicMode === 'daily'
                            ? accentPrimary
                            : colors.text,
                      },
                    ]}
                  >
                    يومياً في وقت محدد
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic();
                    setPeriodicMode('interval');
                  }}
                  activeOpacity={0.8}
                  style={[
                    styles.subSegmentBtn,
                    {
                      backgroundColor:
                        periodicMode === 'interval'
                          ? primaryContainer
                          : surfaceMuted,
                      borderColor:
                        periodicMode === 'interval'
                          ? colors.primary
                          : colors.border,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: periodicMode === 'interval' }}
                >
                  <Repeat
                    size={16}
                    weight="duotone"
                    color={
                      periodicMode === 'interval'
                        ? accentPrimary
                        : colors.textMuted
                    }
                  />
                  <Text
                    style={[
                      styles.subSegmentText,
                      {
                        color:
                          periodicMode === 'interval'
                            ? accentPrimary
                            : colors.text,
                      },
                    ]}
                  >
                    كل فترة زمنية
                  </Text>
                </TouchableOpacity>
              </View>

              {periodicMode === 'daily' ? (
                <DateTimeSelector
                  mode="time"
                  value={dailyTime}
                  onChange={setDailyTime}
                  label="وقت التنبيه اليومي"
                />
              ) : (
                <View style={styles.intervalBlock}>
                  <Text
                    style={[styles.fieldHint, { color: colors.textMuted }]}
                  >
                    تنبيه متكرر كل:
                  </Text>

                  <View style={styles.intervalInputRow}>
                    <TextInput
                      value={intervalValue}
                      onChangeText={(text) =>
                        setIntervalValue(text.replace(/[^0-9]/g, ''))
                      }
                      keyboardType="number-pad"
                      placeholder="30"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.numberInput,
                        {
                          backgroundColor: surfaceMuted,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                      textAlign="center"
                      maxLength={3}
                      accessibilityLabel="قيمة الفترة الزمنية"
                    />

                    <View style={styles.unitRow}>
                      <TouchableOpacity
                        onPress={() => {
                          triggerHaptic();
                          setIntervalUnit('minutes');
                        }}
                        style={[
                          styles.unitButton,
                          {
                            backgroundColor:
                              intervalUnit === 'minutes'
                                ? colors.primary
                                : surfaceMuted,
                            borderColor:
                              intervalUnit === 'minutes'
                                ? colors.primary
                                : colors.border,
                          },
                        ]}
                        accessibilityRole="button"
                      >
                        <Text
                          style={[
                            styles.unitButtonText,
                            {
                              color:
                                intervalUnit === 'minutes'
                                  ? '#FFFFFF'
                                  : colors.text,
                            },
                          ]}
                        >
                          دقائق
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => {
                          triggerHaptic();
                          setIntervalUnit('hours');
                        }}
                        style={[
                          styles.unitButton,
                          {
                            backgroundColor:
                              intervalUnit === 'hours'
                                ? colors.primary
                                : surfaceMuted,
                            borderColor:
                              intervalUnit === 'hours'
                                ? colors.primary
                                : colors.border,
                          },
                        ]}
                        accessibilityRole="button"
                      >
                        <Text
                          style={[
                            styles.unitButtonText,
                            {
                              color:
                                intervalUnit === 'hours'
                                  ? '#FFFFFF'
                                  : colors.text,
                            },
                          ]}
                        >
                          ساعات
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.presetsRow}>
                    {INTERVAL_PRESETS.map((preset) => {
                      const active =
                        intervalValue === preset.value &&
                        intervalUnit === preset.unit;
                      return (
                        <TouchableOpacity
                          key={preset.label}
                          onPress={() => {
                            triggerHaptic();
                            setIntervalValue(preset.value);
                            setIntervalUnit(preset.unit);
                          }}
                          style={[
                            styles.presetChip,
                            {
                              backgroundColor: active
                                ? primaryContainer
                                : surfaceMuted,
                              borderColor: active
                                ? colors.primary
                                : colors.border,
                            },
                          ]}
                          accessibilityRole="button"
                        >
                          <Text
                            style={[
                              styles.presetChipText,
                              {
                                color: active ? accentPrimary : colors.textMuted,
                              },
                            ]}
                          >
                            {preset.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          ) : null}

          {notificationCategory === 'specific' ? (
            <View
              style={[
                styles.card,
                styles.detailsCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                موعد التذكير المحدد
              </Text>
              <DateTimeSelector
                mode="datetime"
                value={specificDateTime}
                onChange={setSpecificDateTime}
                minimumDate={new Date()}
                label="التاريخ والوقت"
              />
            </View>
          ) : null}

          {notificationCategory === 'location' ? (
            <View
              style={[
                styles.card,
                styles.detailsCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.locationHeaderRow}>
                <View style={styles.locationInfoHeader}>
                  <MapPin size={20} weight="duotone" color={accentPrimary} />
                  <Text style={[styles.cardTitle, { color: colors.text }]}>
                    تذكير مرتبط بالموقع
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic();
                    setAddressFormVisible(true);
                  }}
                  activeOpacity={0.8}
                  style={[
                    styles.addAddressInlineBtn,
                    { backgroundColor: primaryContainer },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="إضافة عنوان جديد"
                >
                  <Plus size={14} weight="bold" color={accentPrimary} />
                  <Text
                    style={[
                      styles.addAddressInlineText,
                      { color: accentPrimary },
                    ]}
                  >
                    إضافة عنوان
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.locationDesc, { color: colors.textMuted }]}>
                اختر عنواناً أو أكثر ليصلك الذكر عند دخول نطاقه الجغرافي، أو
                أضف عنواناً جديداً على الخريطة.
              </Text>

              {savedAddresses.length === 0 ? (
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic();
                    setAddressFormVisible(true);
                  }}
                  activeOpacity={0.85}
                  style={[
                    styles.emptyAddressCta,
                    {
                      backgroundColor: surfaceMuted,
                      borderColor: colors.border,
                    },
                  ]}
                  accessibilityRole="button"
                >
                  <MapPin size={20} weight="duotone" color={accentPrimary} />
                  <Text
                    style={[styles.emptyAddressCtaText, { color: accentPrimary }]}
                  >
                    إضافة عنوان جديد على الخريطة
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.addressPickList}>
                  {savedAddresses.map((addr) => {
                    const isSelected = selectedAddressIds.includes(
                      addr.address_id
                    );
                    return (
                      <TouchableOpacity
                        key={addr.address_id}
                        onPress={() => toggleAddressSelection(addr.address_id)}
                        activeOpacity={0.8}
                        style={[
                          styles.addressPickRow,
                          {
                            backgroundColor: isSelected
                              ? primaryContainer
                              : surfaceMuted,
                            borderColor: isSelected
                              ? colors.primary
                              : colors.border,
                          },
                        ]}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: isSelected }}
                      >
                        <View style={styles.addressPickTextGroup}>
                          <Text
                            style={[
                              styles.addressPickName,
                              {
                                color: isSelected ? accentPrimary : colors.text,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {addr.name}
                          </Text>
                          <Text
                            style={[
                              styles.addressPickRadius,
                              { color: colors.textMuted },
                            ]}
                          >
                            {`نطاق ${toArabicDigits(addr.radius)} م`}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.addressCheckCircle,
                            {
                              backgroundColor: isSelected
                                ? colors.primary
                                : 'transparent',
                              borderColor: isSelected
                                ? colors.primary
                                : colors.border,
                            },
                          ]}
                        >
                          {isSelected ? (
                            <Check size={14} weight="bold" color="#FFFFFF" />
                          ) : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          ) : null}

          {/* Save Button */}
          <TouchableOpacity
            onPress={() => void handleSave()}
            disabled={saving || !selectedZikr}
            activeOpacity={0.85}
            style={[
              styles.saveButton,
              { backgroundColor: colors.primary },
              (saving || !selectedZikr) && styles.saveButtonDisabled,
            ]}
            accessibilityRole="button"
            accessibilityLabel="حفظ التذكير"
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <BellRinging size={20} weight="bold" color="#FFFFFF" />
                <Text style={styles.saveButtonText}>حفظ التذكير</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Zikr FlatList Selector Modal */}
      <Modal
        visible={zikrPickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setZikrPickerVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setZikrPickerVisible(false)}
        >
          <Pressable
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={() => undefined}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                اختر الذكر
              </Text>
              <TouchableOpacity
                onPress={() => setZikrPickerVisible(false)}
                style={[styles.closeBtn, { backgroundColor: surfaceMuted }]}
                accessibilityRole="button"
                accessibilityLabel="إغلاق"
              >
                <X size={18} weight="bold" color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.searchBox,
                { backgroundColor: surfaceMuted, borderColor: colors.border },
              ]}
            >
              <MagnifyingGlass
                size={18}
                weight="regular"
                color={colors.textMuted}
              />
              <TextInput
                value={zikrSearchQuery}
                onChangeText={setZikrSearchQuery}
                placeholder="ابحث في الأذكار..."
                placeholderTextColor={colors.textMuted}
                style={[styles.searchInput, { color: colors.text }]}
                textAlign="right"
              />
            </View>

            <FlatList
              data={filteredAzkar}
              keyExtractor={(item) => String(item.azkar_id)}
              renderItem={renderZikrItem}
              contentContainerStyle={styles.zikrListContent}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  لا توجد أذكار مطابقة للبحث
                </Text>
              }
            />
          </Pressable>
        </Pressable>
      </Modal>
      {/* Interactive Map Address Form Modal */}
      <AddressMapFormModal
        visible={addressFormVisible}
        onClose={() => setAddressFormVisible(false)}
        onSave={handleSaveNewAddress}
      />
    </View>
  );
}

export default AddNotificationScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 36,
    gap: 18,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 15,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
  },
  selectButton: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    gap: 12,
  },
  selectButtonContent: {
    flex: 1,
    gap: 4,
  },
  selectButtonTitle: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  selectButtonSubtitle: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  segmentContainer: {
    direction: 'rtl',
    flexDirection: 'row',
    padding: 10,
    gap: 8,
  },
  segmentButton: {
    flex: 1,
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
  },
  segmentText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 14,
    writingDirection: 'rtl',
  },
  detailsCard: {
    padding: 16,
    gap: 14,
  },
  cardTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  subSegmentRow: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 8,
  },
  subSegmentBtn: {
    flex: 1,
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  subSegmentText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 13,
    writingDirection: 'rtl',
  },
  intervalBlock: {
    gap: 10,
  },
  fieldHint: {
    fontFamily: fontFamilies.cairoMedium,
    fontSize: 13,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  intervalInputRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  numberInput: {
    width: 84,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    fontFamily: fontFamilies.cairoBold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  unitRow: {
    flex: 1,
    direction: 'rtl',
    flexDirection: 'row',
    gap: 8,
  },
  unitButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitButtonText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 14,
    writingDirection: 'rtl',
  },
  presetsRow: {
    direction: 'rtl',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  presetChipText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 12,
    writingDirection: 'rtl',
  },
  locationHeaderRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  locationInfoHeader: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addAddressInlineBtn: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  addAddressInlineText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 12,
    writingDirection: 'rtl',
  },
  locationDesc: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  emptyAddressCta: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  emptyAddressCtaText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 14,
    writingDirection: 'rtl',
  },
  addressPickList: {
    gap: 8,
  },
  addressPickRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  addressPickTextGroup: {
    flex: 1,
    gap: 2,
  },
  addressPickName: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 14,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  addressPickRadius: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  addressCheckCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButton: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 15,
    marginTop: 6,
  },
  saveButtonDisabled: {
    opacity: 0.65,
  },
  saveButtonText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 16,
    color: '#FFFFFF',
    writingDirection: 'rtl',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '78%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  modalHeader: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 18,
    writingDirection: 'rtl',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 15,
    writingDirection: 'rtl',
  },
  zikrListContent: {
    gap: 8,
    paddingBottom: 16,
  },
  zikrOptionRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  zikrOptionTextWrap: {
    flex: 1,
    gap: 3,
  },
  zikrOptionTitle: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 15,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  zikrOptionContent: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  emptyText: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 24,
    writingDirection: 'rtl',
  },
});
