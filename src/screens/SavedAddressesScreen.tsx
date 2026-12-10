import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useFocusEffect } from '@react-navigation/native';
import {
  CheckCircle,
  LinkSimple,
  MapPin,
  Plus,
  Trash,
  X,
} from 'phosphor-react-native';
import Header from '../components/Header';
import { db } from '../db/database';
import {
  getAddressesWithNotificationCount,
  getNotificationsForAddress,
  linkNotificationToAddress,
  unlinkNotificationFromAddress,
  type AddressWithNotificationCount,
  type Notification as AddressNotification,
} from '../services/LocationDB';
import { NotificationService } from '../services/NotificationService';
import { useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

interface AzkarOptionRow {
  azkar_id: number;
  name: string | null;
  content: string | null;
}

const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_ACCENT_CONTAINER = '#FFEFCE';
const PALETTE_ON_ACCENT_CONTAINER = '#3D2E00';
const PALETTE_SURFACE_MUTED = '#F4F0E8';

function formatLinkedCount(count: number): string {
  const ar = toArabicDigits(count);
  if (count === 0) return 'لا توجد تذكيرات مرتبطة';
  if (count === 1) return 'تذكير واحد مرتبط';
  if (count === 2) return 'تذكيران مرتبطان';
  if (count <= 10) return `${ar} تذكيرات مرتبطة`;
  return `${ar} تذكيراً مرتبطاً`;
}

export function SavedAddressesScreen() {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );

  const vibrationEnabled = useSettings((state) => state.haptics === 'true');

  const [addresses, setAddresses] = useState<AddressWithNotificationCount[]>(
    []
  );
  const [trackingActive, setTrackingActive] = useState<boolean>(false);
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
  const [pickingZikrToLink, setPickingZikrToLink] = useState<boolean>(false);
  const [azkarOptions, setAzkarOptions] = useState<AzkarOptionRow[]>([]);

  const triggerHaptic = useCallback(() => {
    if (vibrationEnabled) {
      void Haptics.selectionAsync();
    }
  }, [vibrationEnabled]);

  const refreshAddresses = useCallback(() => {
    try {
      setAddresses(getAddressesWithNotificationCount());
    } catch {
      setAddresses([]);
    }
  }, []);

  const refreshTrackingStatus = useCallback(async () => {
    const active = await NotificationService.isLocationTrackingActive();
    setTrackingActive(active);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshAddresses();
      void refreshTrackingStatus();
    }, [refreshAddresses, refreshTrackingStatus])
  );

  useEffect(() => {
    if (!pickingZikrToLink || azkarOptions.length > 0) {
      return;
    }

    try {
      const rows = db.getAllSync<AzkarOptionRow>(
        `SELECT a.azkar_id, a.name, d.content
         FROM azkar a
         LEFT JOIN azkar_description d
           ON a.azkar_id = d.azkar_id AND d.language = 0
         ORDER BY a.azkar_id ASC`
      );
      setAzkarOptions(rows);
    } catch {
      setAzkarOptions([]);
    }
  }, [azkarOptions.length, pickingZikrToLink]);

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
        await refreshTrackingStatus();
      } catch {
        Alert.alert('خطأ', 'تعذر حفظ الموقع وتفعيل التذكير الجغرافي.');
      }
    },
    [refreshAddresses, refreshTrackingStatus]
  );

  const handleAddCurrentLocation = useCallback(async () => {
    if (addingLocation) {
      return;
    }

    triggerHaptic();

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
  }, [addingLocation, saveNewLocation, triggerHaptic]);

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
              triggerHaptic();
              await NotificationService.deleteLocationAndSync(item.address_id);
              refreshAddresses();
              if (selectedAddress?.address_id === item.address_id) {
                setSelectedAddress(null);
                setLinkedNotifications([]);
                setPickingZikrToLink(false);
              }
              await refreshTrackingStatus();
            })();
          },
        },
      ]);
    },
    [refreshAddresses, refreshTrackingStatus, selectedAddress, triggerHaptic]
  );

  const openAddressModal = useCallback(
    (item: AddressWithNotificationCount) => {
      triggerHaptic();
      setPickingZikrToLink(false);
      try {
        setLinkedNotifications(getNotificationsForAddress(item.address_id));
      } catch {
        setLinkedNotifications([]);
      }
      setSelectedAddress(item);
    },
    [triggerHaptic]
  );

  const closeAddressModal = useCallback(() => {
    setSelectedAddress(null);
    setPickingZikrToLink(false);
  }, []);

  const handleUnlinkNotification = useCallback(
    (notificationId: number) => {
      if (!selectedAddress) {
        return;
      }

      triggerHaptic();
      try {
        unlinkNotificationFromAddress(
          selectedAddress.address_id,
          notificationId
        );
        setLinkedNotifications(
          getNotificationsForAddress(selectedAddress.address_id)
        );
        refreshAddresses();
      } catch {
        Alert.alert('خطأ', 'تعذر إلغاء ربط الذكر بهذا الموقع.');
      }
    },
    [refreshAddresses, selectedAddress, triggerHaptic]
  );

  const handleLinkZikr = useCallback(
    (zikr: AzkarOptionRow) => {
      if (!selectedAddress) {
        return;
      }

      triggerHaptic();
      try {
        const existing = db.getFirstSync<{ notification_id: number }>(
          'SELECT notification_id FROM notification WHERE azkar_id = ? AND notification_type = 3 AND status = 1',
          [zikr.azkar_id]
        );

        let notificationId = existing?.notification_id;
        if (!notificationId) {
          const insertResult = db.runSync(
            'INSERT INTO notification (azkar_id, notification_type, status) VALUES (?, 3, 1)',
            [zikr.azkar_id]
          );
          notificationId = insertResult.lastInsertRowId;
        }

        linkNotificationToAddress(selectedAddress.address_id, notificationId);
        setLinkedNotifications(
          getNotificationsForAddress(selectedAddress.address_id)
        );
        refreshAddresses();
        setPickingZikrToLink(false);
      } catch {
        Alert.alert('خطأ', 'تعذر ربط الذكر بهذا الموقع.');
      }
    },
    [refreshAddresses, selectedAddress, triggerHaptic]
  );

  return (
    <View style={[styles.container, colorStyles.container]}>
      <Header
        title="العناوين المحفوظة"
        subtitle="أماكن التذكير الجغرافي والأذكار المرتبطة بها"
        showBack
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Tracking Status Banner */}
        <View style={[styles.statusCard, colorStyles.card]}>
          <View style={styles.statusIconBox}>
            <View style={[styles.iconBox, colorStyles.accentIconBox]}>
              <MapPin
                size={20}
                weight={trackingActive ? 'fill' : 'duotone'}
                color={
                  isDark ? colors.gold : PALETTE_ON_ACCENT_CONTAINER
                }
              />
            </View>
            <View style={styles.statusTextGroup}>
              <Text style={[styles.rowLabel, colorStyles.text]}>
                التذكير الجغرافي التلقائي
              </Text>
              <Text style={[styles.subtext, colorStyles.muted]}>
                {trackingActive
                  ? 'مفعّل • يصلك الذكر عند دخول نطاق ٢٠٠ م'
                  : 'أضف موقعاً واحداً على الأقل لتفعيل المراقبة'}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.statusPill,
              trackingActive
                ? colorStyles.statusPillActive
                : colorStyles.statusPillIdle,
            ]}
          >
            <Text
              style={[
                styles.statusPillText,
                trackingActive
                  ? colorStyles.statusPillTextActive
                  : colorStyles.statusPillTextIdle,
              ]}
            >
              {trackingActive ? 'نشط' : 'متوقف'}
            </Text>
          </View>
        </View>

        {/* Add Current Location CTA */}
        <TouchableOpacity
          onPress={() => void handleAddCurrentLocation()}
          activeOpacity={0.85}
          disabled={addingLocation}
          style={[
            styles.addLocationButton,
            colorStyles.addButton,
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
              <Text style={styles.addLocationButtonText}>إضافة موقع حالي</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Saved Addresses List */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeading, colorStyles.sectionHeading]}>
            أماكن التذكير
          </Text>
          <View style={[styles.cardGroup, colorStyles.card]}>
            {addresses.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={[styles.emptyText, colorStyles.muted]}>
                  لا توجد أماكن محفوظة للتذكير بعد. اضغط على "إضافة موقع حالي"
                  لإضافة أول عنوان.
                </Text>
              </View>
            ) : (
              addresses.map((item, index) => (
                <React.Fragment key={item.address_id}>
                  {index > 0 ? (
                    <View style={[styles.divider, colorStyles.divider]} />
                  ) : null}
                  <View style={styles.addressRow}>
                    <TouchableOpacity
                      onPress={() => openAddressModal(item)}
                      activeOpacity={0.75}
                      style={styles.addressInfoGroup}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.name}، ${formatLinkedCount(item.notificationCount)}`}
                    >
                      <View style={[styles.iconBox, colorStyles.accentIconBox]}>
                        <MapPin
                          size={18}
                          weight="duotone"
                          color={
                            isDark ? colors.gold : PALETTE_ON_ACCENT_CONTAINER
                          }
                        />
                      </View>
                      <View style={styles.statusTextGroup}>
                        <Text
                          style={[styles.rowLabel, colorStyles.text]}
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                        <Text
                          style={[styles.subtext, colorStyles.muted]}
                          numberOfLines={1}
                        >
                          {`${formatLinkedCount(item.notificationCount)} • نطاق ${toArabicDigits(item.radius)} م`}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handleDeleteAddress(item)}
                      hitSlop={8}
                      style={[styles.deleteBtn, colorStyles.deleteBtn]}
                      accessibilityRole="button"
                      accessibilityLabel={`حذف موقع ${item.name}`}
                    >
                      <Trash size={18} weight="regular" color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                </React.Fragment>
              ))
            )}
          </View>
        </View>
      </ScrollView>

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
            <Text style={[styles.modalTitle, colorStyles.text]}>
              إضافة موقع تذكير
            </Text>
            <Text style={[styles.modalSubtitle, colorStyles.muted]}>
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
                <Text style={[styles.modalCancelText, colorStyles.text]}>
                  إلغاء
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleConfirmAndroidAddressName}
                style={[styles.modalSaveBtn, colorStyles.addButton]}
                accessibilityRole="button"
              >
                <Text style={styles.modalSaveText}>حفظ</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Linked Notifications & Link Zikr Modal */}
      <Modal
        visible={selectedAddress !== null}
        transparent
        animationType="fade"
        onRequestClose={closeAddressModal}
      >
        <Pressable style={styles.modalBackdrop} onPress={closeAddressModal}>
          <Pressable
            style={[styles.modalCard, colorStyles.modalCard]}
            onPress={() => undefined}
          >
            <View style={styles.linkedModalHeader}>
              <Text
                style={[styles.modalTitle, colorStyles.text]}
                numberOfLines={1}
              >
                {pickingZikrToLink
                  ? `ربط ذكر بـ ${selectedAddress?.name ?? ''}`
                  : (selectedAddress?.name ?? '')}
              </Text>
              <TouchableOpacity
                onPress={closeAddressModal}
                style={[styles.modalCloseBtn, colorStyles.modalCancelBtn]}
                accessibilityRole="button"
                accessibilityLabel="إغلاق"
              >
                <X size={16} weight="bold" color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            {pickingZikrToLink ? (
              <ScrollView
                style={styles.linkedListScroll}
                showsVerticalScrollIndicator={false}
              >
                {azkarOptions.map((zikr, index) => {
                  const title =
                    zikr.name?.trim() ||
                    zikr.content?.trim() ||
                    `ذكر رقم ${toArabicDigits(zikr.azkar_id)}`;
                  return (
                    <TouchableOpacity
                      key={zikr.azkar_id}
                      onPress={() => handleLinkZikr(zikr)}
                      activeOpacity={0.75}
                      style={[
                        styles.linkedNotifItem,
                        colorStyles.linkedNotifItem,
                        index > 0 && styles.linkedNotifItemSpacing,
                      ]}
                      accessibilityRole="button"
                    >
                      <View style={styles.pickZikrRow}>
                        <Text
                          style={[styles.linkedNotifText, colorStyles.text]}
                          numberOfLines={2}
                        >
                          {title}
                        </Text>
                        <CheckCircle
                          size={18}
                          weight="duotone"
                          color={colors.primary}
                        />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : linkedNotifications.length === 0 ? (
              <View style={styles.emptyLinkedBox}>
                <Text style={[styles.emptyText, colorStyles.muted]}>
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
                    <View style={styles.linkedRowContent}>
                      <Text
                        style={[
                          styles.linkedNotifText,
                          styles.linkedTextFlex,
                          colorStyles.text,
                        ]}
                      >
                        {notif.text?.trim() || 'ذكر مرتبط'}
                      </Text>
                      <TouchableOpacity
                        onPress={() =>
                          handleUnlinkNotification(notif.notification_id)
                        }
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="إزالة الربط"
                      >
                        <Trash
                          size={16}
                          weight="regular"
                          color={colors.danger}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </ScrollView>
            )}

            <View style={styles.modalActions}>
              {pickingZikrToLink ? (
                <TouchableOpacity
                  onPress={() => setPickingZikrToLink(false)}
                  style={[styles.modalCancelBtn, colorStyles.modalCancelBtn]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.modalCancelText, colorStyles.text]}>
                    رجوع
                  </Text>
                </TouchableOpacity>
              ) : (
                <>
                  <TouchableOpacity
                    onPress={closeAddressModal}
                    style={[styles.modalCancelBtn, colorStyles.modalCancelBtn]}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.modalCancelText, colorStyles.text]}>
                      إغلاق
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      triggerHaptic();
                      setPickingZikrToLink(true);
                    }}
                    style={[
                      styles.modalSaveBtn,
                      styles.linkZikrBtn,
                      colorStyles.addButton,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="ربط ذكر"
                  >
                    <LinkSimple size={16} weight="bold" color="#FFFFFF" />
                    <Text style={styles.modalSaveText}>ربط ذكر</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export default SavedAddressesScreen;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const surfaceMuted = isDark ? '#1A2B23' : PALETTE_SURFACE_MUTED;
  const primaryContainer = isDark ? '#172C22' : PALETTE_PRIMARY_CONTAINER;
  const accentContainer = isDark ? '#33290D' : PALETTE_ACCENT_CONTAINER;
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;

  return StyleSheet.create({
    container: {
      backgroundColor: colors.background,
    },
    card: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: colors.primary,
    },
    text: {
      color: colors.text,
    },
    muted: {
      color: colors.textMuted,
    },
    sectionHeading: {
      color: colors.textMuted,
    },
    divider: {
      backgroundColor: colors.border,
    },
    accentIconBox: {
      backgroundColor: accentContainer,
    },
    statusPillActive: {
      backgroundColor: primaryContainer,
      borderColor: colors.primary,
    },
    statusPillIdle: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    statusPillTextActive: {
      color: accentPrimary,
    },
    statusPillTextIdle: {
      color: colors.textMuted,
    },
    addButton: {
      backgroundColor: colors.primary,
      shadowColor: colors.primary,
    },
    deleteBtn: {
      backgroundColor: isDark ? '#2B1618' : '#FEF2F2',
    },
    modalCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    modalCancelBtn: {
      backgroundColor: surfaceMuted,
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
    gap: 16,
  },
  statusCard: {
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
  statusIconBox: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  statusTextGroup: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  rowLabel: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  subtext: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 13,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  statusPill: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 12,
    writingDirection: 'rtl',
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
  section: {
    gap: 8,
  },
  sectionHeading: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 16,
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
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  emptyBox: {
    paddingVertical: 20,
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
  deleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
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
    flexShrink: 1,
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
    color: '#FFFFFF',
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
    maxHeight: 240,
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
  linkedRowContent: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pickZikrRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  linkedTextFlex: {
    flex: 1,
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
