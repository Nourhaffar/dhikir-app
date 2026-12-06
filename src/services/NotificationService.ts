import { Alert, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { navigateToTab } from '../navigation/navigationRef';
import { useSettings } from '../store/useSettings';
import { useStore } from '../store/useStore';
import {
  clearGeofenceNotificationContent,
  GEOFENCE_REGION_IDENTIFIER,
  GEOFENCE_TASK_NAME,
  ISTIGFAR_CATEGORY_IDENTIFIER,
  REMINDERS_ANDROID_CHANNEL_ID,
  setGeofenceNotificationContent,
} from './GeofenceTask';
import {
  addAddress,
  deleteAddress,
  getAllAddresses,
  getNotificationsForAddress,
  type Notification as AddressNotification,
} from './LocationDB';

export const NOTIFICATION_CATEGORIES = {
  ISTIGFAR_REMINDER: ISTIGFAR_CATEGORY_IDENTIFIER,
} as const;

export const NOTIFICATION_ACTIONS = {
  INCREMENT_ISTIGFAR: 'INCREMENT_ISTIGFAR',
  OPEN_AZKAR: 'OPEN_AZKAR',
  DISMISS: 'DISMISS',
} as const;

export const REMINDER_IDENTIFIERS = {
  ISTIGFAR_DAILY: 'istigfar_reminder_daily',
} as const;

const PRIMARY_NOTIFICATION_COLOR = '#0F5132';

const ISTIGFAR_CATEGORY_ACTIONS: Notifications.NotificationAction[] = [
  {
    identifier: NOTIFICATION_ACTIONS.INCREMENT_ISTIGFAR,
    buttonTitle: 'سبّح (+1)',
    options: {
      opensAppToForeground: false,
    },
  },
  {
    identifier: NOTIFICATION_ACTIONS.OPEN_AZKAR,
    buttonTitle: 'الأذكار',
    options: {
      opensAppToForeground: true,
    },
  },
  {
    identifier: NOTIFICATION_ACTIONS.DISMISS,
    buttonTitle: 'لاحقاً',
    options: {
      isDestructive: true,
      opensAppToForeground: false,
    },
  },
];

/**
 * Unified notification service handling both daily time-based reminders
 * and location-based geofencing notifications.
 */
class NotificationServiceClass {
  private responseSubscription: Notifications.EventSubscription | null = null;
  private handlerConfigured = false;
  private categoriesRegistered = false;

  /**
   * Configures foreground presentation, Android channel, interactive categories,
   * notification permissions, and response listeners on startup.
   */
  public async init(): Promise<void> {
    if (Platform.OS === 'web') {
      return;
    }

    try {
      this.configureNotificationHandler();
      await this.configureAndroidChannelAsync();
      await this.registerNotificationCategoriesAsync();
      await this.requestNotificationPermissionsAsync();
      this.registerResponseListener();

      const lastResponse = Notifications.getLastNotificationResponse();
      if (lastResponse) {
        this.handleNotificationResponse(lastResponse);
        Notifications.clearLastNotificationResponse();
      }
    } catch (error) {
      console.warn('[NotificationService] Initialization warning:', error);
    }
  }

  /**
   * Removes active notification response listeners (e.g., on root unmount).
   */
  public cleanup(): void {
    this.responseSubscription?.remove();
    this.responseSubscription = null;
  }

  /**
   * Registers interactive notification action categories (e.g. Istigfar buttons).
   */
  public async registerNotificationCategoriesAsync(): Promise<void> {
    if (Platform.OS === 'web' || this.categoriesRegistered) {
      return;
    }

    try {
      await Notifications.setNotificationCategoryAsync(
        NOTIFICATION_CATEGORIES.ISTIGFAR_REMINDER,
        ISTIGFAR_CATEGORY_ACTIONS
      );
      this.categoriesRegistered = true;
    } catch (error) {
      console.warn('[NotificationService] Category registration failed:', error);
    }
  }

  /**
   * Requests local notification permissions if not already granted.
   */
  public async requestNotificationPermissionsAsync(): Promise<boolean> {
    if (Platform.OS === 'web') {
      return false;
    }

    try {
      const existing = await Notifications.getPermissionsAsync();
      if (
        existing.granted ||
        existing.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
      ) {
        return true;
      }

      const requested = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });

      return (
        requested.granted ||
        requested.ios?.status ===
          Notifications.IosAuthorizationStatus.PROVISIONAL
      );
    } catch {
      return false;
    }
  }

  /**
   * Requests foreground and background location permissions required for geofencing.
   * Returns `false` if either permission is denied.
   */
  public async requestPermissions(): Promise<boolean> {
    return this.requestLocationPermissionsAsync(false);
  }

  /**
   * Requests foreground and background location permissions required for geofencing.
   * Shows an informative alert when `showAlertOnDeny` is true.
   */
  public async requestLocationPermissionsAsync(
    showAlertOnDeny = false
  ): Promise<boolean> {
    if (Platform.OS === 'web') {
      return false;
    }

    try {
      const foreground = await Location.requestForegroundPermissionsAsync();
      if (foreground.status !== Location.PermissionStatus.GRANTED) {
        if (showAlertOnDeny) {
          Alert.alert(
            'إذن الموقع مطلوب',
            'يرجى السماح بالوصول إلى الموقع لتفعيل التذكيرات المعتمدة على الموقع.'
          );
        }
        return false;
      }

      const background = await Location.requestBackgroundPermissionsAsync();
      if (background.status !== Location.PermissionStatus.GRANTED) {
        if (showAlertOnDeny) {
          Alert.alert(
            'إذن الموقع في الخلفية',
            'يرجى اختيار "السماح دائماً" للموقع حتى تصلك التذكيرات عند دخول المكان المحدد.'
          );
        }
        return false;
      }

      return true;
    } catch (error) {
      if (showAlertOnDeny) {
        const message =
          error instanceof Error
            ? error.message
            : 'تعذر التحقق من أذونات الموقع.';
        Alert.alert('خطأ في الموقع', message);
      }
      return false;
    }
  }

  /**
   * Schedules a daily repeating local notification at the given 24-hour time.
   * Uses `SchedulableTriggerInputTypes.DAILY` (Expo SDK 58 equivalent of daily
   * `{ hour, minute, repeats: true }`) with interactive category buttons.
   */
  public async scheduleTimeBasedNotification(
    id: string,
    title: string,
    body: string,
    hour: number,
    minute: number,
    categoryIdentifier: string = NOTIFICATION_CATEGORIES.ISTIGFAR_REMINDER
  ): Promise<string | null> {
    if (Platform.OS === 'web') {
      return null;
    }

    if (
      !Number.isInteger(hour) ||
      hour < 0 ||
      hour > 23 ||
      !Number.isInteger(minute) ||
      minute < 0 ||
      minute > 59
    ) {
      console.warn(
        '[NotificationService] Invalid schedule time:',
        hour,
        minute
      );
      return null;
    }

    try {
      const ready = await this.prepareLocalNotificationAsync();
      if (!ready) {
        return null;
      }
      await this.cancelNotification(id);

      const soundEnabled = useSettings.getState().soundEnabled === 'true';

      const trigger: Notifications.DailyTriggerInput = {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        ...(Platform.OS === 'android'
          ? { channelId: REMINDERS_ANDROID_CHANNEL_ID }
          : {}),
      };

      return await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: {
          title,
          body,
          categoryIdentifier,
          color: PRIMARY_NOTIFICATION_COLOR,
          sound: soundEnabled ? 'default' : false,
        },
        trigger,
      });
    } catch (error) {
      console.warn(
        '[NotificationService] Failed to schedule time-based notification:',
        error
      );
      return null;
    }
  }

  /**
   * Ensures notification permissions, Android channel, and interactive categories
   * are ready before scheduling a local notification.
   */
  public async prepareLocalNotificationAsync(): Promise<boolean> {
    if (Platform.OS === 'web') {
      return false;
    }

    const granted = await this.requestNotificationPermissionsAsync();
    if (!granted) {
      Alert.alert(
        'إذن الإشعارات',
        'يرجى السماح بالإشعارات من إعدادات الجهاز لتفعيل التذكيرات اليومية.'
      );
      return false;
    }

    await this.configureAndroidChannelAsync();
    await this.registerNotificationCategoriesAsync();
    return true;
  }

  /**
   * Returns all active Azkar notifications linked to the specified saved address.
   */
  public getNotificationsForAddress(addressId: number): AddressNotification[] {
    return getNotificationsForAddress(addressId);
  }

  /**
   * Cancels a scheduled notification by its identifier.
   */
  public async cancelNotification(id: string): Promise<void> {
    if (Platform.OS === 'web') {
      return;
    }

    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // Ignore if no scheduled notification exists for this identifier
    }
  }

  /**
   * Starts geofencing around the specified coordinates and triggers a local
   * notification via `GeofenceTask` when the user enters the region.
   */
  public async startLocationTracking(
    latitude: number,
    longitude: number,
    radius: number,
    title: string,
    body: string
  ): Promise<boolean> {
    if (Platform.OS === 'web') {
      Alert.alert(
        'غير مدعوم',
        'تذكيرات الموقع الجغرافي غير مدعومة على المتصفح.'
      );
      return false;
    }

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      !Number.isFinite(radius) ||
      radius <= 0
    ) {
      Alert.alert('بيانات غير صالحة', 'تعذر تحديد إحداثيات أو نطاق الموقع.');
      return false;
    }

    try {
      const taskManagerAvailable = await TaskManager.isAvailableAsync();
      if (!taskManagerAvailable) {
        Alert.alert(
          'الموقع في الخلفية غير متاح',
          'يتطلب تتبع النطاق الجغرافي تشغيل التطبيق عبر Development Build.'
        );
        return false;
      }

      const notifGranted = await this.requestNotificationPermissionsAsync();
      if (!notifGranted) {
        Alert.alert(
          'إذن الإشعارات',
          'يرجى السماح بالإشعارات لتصلك تنبيهات الموقع.'
        );
        return false;
      }

      const locationGranted = await this.requestLocationPermissionsAsync(true);
      if (!locationGranted) {
        return false;
      }

      await this.configureAndroidChannelAsync();
      await this.registerNotificationCategoriesAsync();

      setGeofenceNotificationContent(GEOFENCE_REGION_IDENTIFIER, {
        title,
        body,
      });

      await Location.startGeofencingAsync(GEOFENCE_TASK_NAME, [
        {
          identifier: GEOFENCE_REGION_IDENTIFIER,
          latitude,
          longitude,
          radius,
          notifyOnEnter: true,
          notifyOnExit: false,
        },
      ]);

      return true;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'تعذر تفعيل تتبع الموقع الجغرافي.';
      Alert.alert('تعذر تفعيل تذكير الموقع', message);
      return false;
    }
  }

  /**
   * Stops active geofencing location tracking if registered.
   */
  public async stopLocationTracking(): Promise<void> {
    if (Platform.OS === 'web') {
      return;
    }

    try {
      const started = await Location.hasStartedGeofencingAsync(
        GEOFENCE_TASK_NAME
      );
      if (started) {
        await Location.stopGeofencingAsync(GEOFENCE_TASK_NAME);
      }
      clearGeofenceNotificationContent();
    } catch {
      // Ignore if geofencing task is not currently registered
    }
  }

  /**
   * Synchronizes registered OS geofences with all saved addresses in SQLite.
   * Stops geofencing when no addresses exist; silently no-ops if permissions or
   * TaskManager are unavailable.
   */
  public async syncGeofences(): Promise<void> {
    if (Platform.OS === 'web') {
      return;
    }

    try {
      const addresses = getAllAddresses();
      if (addresses.length === 0) {
        const started = await Location.hasStartedGeofencingAsync(
          GEOFENCE_TASK_NAME
        );
        if (started) {
          await Location.stopGeofencingAsync(GEOFENCE_TASK_NAME);
        }
        return;
      }

      const taskManagerAvailable = await TaskManager.isAvailableAsync();
      if (!taskManagerAvailable) {
        return;
      }

      const foreground = await Location.getForegroundPermissionsAsync();
      const background = await Location.getBackgroundPermissionsAsync();
      if (
        foreground.status !== Location.PermissionStatus.GRANTED ||
        background.status !== Location.PermissionStatus.GRANTED
      ) {
        return;
      }

      await this.configureAndroidChannelAsync();
      await this.registerNotificationCategoriesAsync();

      const regions: Location.LocationRegion[] = addresses.map((addr) => ({
        identifier: String(addr.address_id),
        latitude: addr.latitude,
        longitude: addr.longitude,
        radius: addr.radius,
        notifyOnEnter: true,
        notifyOnExit: false,
      }));

      await Location.startGeofencingAsync(GEOFENCE_TASK_NAME, regions);
    } catch (error) {
      console.warn('[NotificationService] Failed to sync geofences:', error);
    }
  }

  /**
   * Saves a new address in SQLite and re-syncs registered geofences.
   */
  public async addLocationAndSync(
    name: string,
    lat: number,
    lng: number,
    radius: number
  ): Promise<number> {
    const addressId = addAddress(name, lat, lng, radius);
    await this.syncGeofences();
    return addressId;
  }

  /**
   * Deletes an address from SQLite and re-syncs registered geofences.
   */
  public async deleteLocationAndSync(addressId: number): Promise<void> {
    deleteAddress(addressId);
    await this.syncGeofences();
  }

  /**
   * Returns whether geofence tracking is currently active.
   */
  public async isLocationTrackingActive(): Promise<boolean> {
    if (Platform.OS === 'web') {
      return false;
    }

    try {
      return await Location.hasStartedGeofencingAsync(GEOFENCE_TASK_NAME);
    } catch {
      return false;
    }
  }

  private configureNotificationHandler(): void {
    if (this.handlerConfigured) {
      return;
    }

    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: useSettings.getState().soundEnabled === 'true',
        shouldSetBadge: false,
      }),
    });
    this.handlerConfigured = true;
  }

  private async configureAndroidChannelAsync(): Promise<void> {
    if (Platform.OS !== 'android') {
      return;
    }

    await Notifications.setNotificationChannelAsync(
      REMINDERS_ANDROID_CHANNEL_ID,
      {
        name: 'التذكيرات اليومية',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: PRIMARY_NOTIFICATION_COLOR,
        sound: 'default',
      }
    );
  }

  private registerResponseListener(): void {
    this.responseSubscription?.remove();
    this.responseSubscription =
      Notifications.addNotificationResponseReceivedListener((response) => {
        this.handleNotificationResponse(response);
      });
  }

  private handleNotificationResponse(
    response: Notifications.NotificationResponse
  ): void {
    const { actionIdentifier, notification } = response;
    const notificationId = notification.request.identifier;

    switch (actionIdentifier) {
      case NOTIFICATION_ACTIONS.INCREMENT_ISTIGFAR: {
        useStore.getState().increment();
        void this.dismissDeliveredNotificationAsync(notificationId);
        break;
      }
      case NOTIFICATION_ACTIONS.OPEN_AZKAR: {
        navigateToTab('Azkar');
        break;
      }
      case NOTIFICATION_ACTIONS.DISMISS: {
        void this.dismissDeliveredNotificationAsync(notificationId);
        break;
      }
      default:
        break;
    }
  }

  private async dismissDeliveredNotificationAsync(
    notificationId: string
  ): Promise<void> {
    try {
      await Notifications.dismissNotificationAsync(notificationId);
    } catch {
      // Ignore if notification was already dismissed by the OS
    }
  }
}

export const NotificationService = new NotificationServiceClass();
export default NotificationService;
