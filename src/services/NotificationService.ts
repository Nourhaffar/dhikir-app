import { Alert, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { navigateToTab } from '../navigation/navigationRef';
import { useStore } from '../store/useStore';
import {
  clearGeofenceNotificationContent,
  DEFAULT_ANDROID_CHANNEL_ID,
  GEOFENCE_REGION_IDENTIFIER,
  GEOFENCE_TASK_NAME,
  ISTIGFAR_CATEGORY_IDENTIFIER,
  setGeofenceNotificationContent,
} from './GeofenceTask';
import {
  addAddress,
  deleteAddress,
  getAllAddresses,
  getNotificationsForAddress,
  updateAddress,
  type Notification as AddressNotification,
} from './LocationDB';

export const ISTIGFAR_CHANNEL_ID = 'istigfar-reminder';
export const ISTIGFAR_CHANNEL_NAME = 'تذكير الاستغفار';

export { DEFAULT_ANDROID_CHANNEL_ID };

export const DEFAULT_ISTIGFAR_NOTIFICATION = {
  title: 'حان وقت الاستغفار',
  body: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ - رطّب لسانك بذكر الله.',
} as const;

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

export interface DailyTimeTriggerConfig {
  hour: number;
  minute: number;
  repeats?: boolean;
  weekday?: number;
}

export interface IntervalTriggerConfig {
  seconds: number;
  repeats?: boolean;
}

export type ScheduleNotificationTriggerConfig =
  | Date
  | DailyTimeTriggerConfig
  | IntervalTriggerConfig;

export interface ScheduleNotificationConfig {
  id?: string;
  title?: string;
  body?: string;
  type: 'time' | 'interval';
  trigger: ScheduleNotificationTriggerConfig;
  categoryIdentifier?: string;
  data?: Record<string, unknown>;
  sound?: boolean;
}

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

function isIntervalTrigger(
  trigger: ScheduleNotificationTriggerConfig
): trigger is IntervalTriggerConfig {
  return !(trigger instanceof Date) && 'seconds' in trigger;
}

function computeNextDateForTime(hour: number, minute: number): Date {
  const now = new Date();
  const next = new Date(now);
  next.setHours(hour, minute, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return next;
}

/**
 * Unified notification service handling time/interval local notifications
 * and location-based geofencing notifications.
 */
class NotificationServiceClass {
  private responseSubscription: Notifications.EventSubscription | null = null;
  private handlerConfigured = false;
  private categoriesRegistered = false;

  /**
   * Configures foreground presentation, Android 'istigfar-reminder' channel (MAX importance),
   * interactive categories, notification permissions, and response listeners on startup.
   */
  public async init(): Promise<void> {
    if (Platform.OS === 'web') {
      return;
    }

    try {
      this.configureNotificationHandler();

      if (Platform.OS === 'android') {
        const channel = await this.configureAndroidChannelAsync();
        console.log(
          '[NotificationService] Android channel created:',
          channel?.id ?? ISTIGFAR_CHANNEL_ID
        );
      }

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
   * Schedules a local notification using the latest Expo SDK 58 trigger APIs.
   * Accepts a `Date`, `{ hour, minute, repeats, weekday? }`, or `{ seconds, repeats }`.
   */
  public async scheduleNotification(
    config: ScheduleNotificationConfig
  ): Promise<string | null> {
    if (Platform.OS === 'web') {
      return null;
    }

    try {
      const ready = await this.prepareLocalNotificationAsync();
      if (!ready) {
        return null;
      }

      const expoTrigger = this.buildExpoTrigger(config);
      if (!expoTrigger) {
        return null;
      }

      if (config.id) {
        await this.cancelNotification(config.id);
      }

      const title = config.title?.trim() || DEFAULT_ISTIGFAR_NOTIFICATION.title;
      const body = config.body?.trim() || DEFAULT_ISTIGFAR_NOTIFICATION.body;
      const categoryIdentifier =
        config.categoryIdentifier ?? NOTIFICATION_CATEGORIES.ISTIGFAR_REMINDER;

      return await Notifications.scheduleNotificationAsync({
        ...(config.id ? { identifier: config.id } : {}),
        content: {
          title,
          body,
          color: PRIMARY_NOTIFICATION_COLOR,
          priority: Notifications.AndroidNotificationPriority.MAX,
          categoryIdentifier,
          sound: config.sound === false ? false : 'default',
          data: {
            style: 'big_text',
            categoryIdentifier,
            ...(config.data ?? {}),
          },
        },
        trigger: expoTrigger,
      });
    } catch (error) {
      console.warn('[NotificationService] Failed to schedule notification:', error);
      return null;
    }
  }

  /**
   * Schedules a daily repeating local notification at the given 24-hour time.
   */
  public async scheduleTimeBasedNotification(
    id: string,
    title: string,
    body: string,
    hour: number,
    minute: number,
    categoryIdentifier: string = NOTIFICATION_CATEGORIES.ISTIGFAR_REMINDER
  ): Promise<string | null> {
    return this.scheduleNotification({
      id,
      title,
      body,
      type: 'time',
      trigger: { hour, minute, repeats: true },
      categoryIdentifier,
    });
  }

  /**
   * Sends an immediate local notification through the configured Android channel.
   */
  public async presentImmediateNotification(
    title: string = DEFAULT_ISTIGFAR_NOTIFICATION.title,
    body: string = DEFAULT_ISTIGFAR_NOTIFICATION.body,
    categoryIdentifier: string = NOTIFICATION_CATEGORIES.ISTIGFAR_REMINDER,
    data?: Record<string, unknown>
  ): Promise<string | null> {
    if (Platform.OS === 'web') {
      return null;
    }

    const ready = await this.prepareLocalNotificationAsync();
    if (!ready) {
      return null;
    }

    const resolvedTitle = title.trim() || DEFAULT_ISTIGFAR_NOTIFICATION.title;
    const resolvedBody = body.trim() || DEFAULT_ISTIGFAR_NOTIFICATION.body;

    const trigger: Notifications.NotificationTriggerInput =
      Platform.OS === 'android'
        ? { channelId: ISTIGFAR_CHANNEL_ID }
        : null;

    return Notifications.scheduleNotificationAsync({
      content: {
        title: resolvedTitle,
        body: resolvedBody,
        color: PRIMARY_NOTIFICATION_COLOR,
        priority: Notifications.AndroidNotificationPriority.MAX,
        categoryIdentifier,
        sound: 'default',
        data: {
          style: 'big_text',
          categoryIdentifier,
          ...(data ?? {}),
        },
      },
      trigger,
    });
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
        'يرجى السماح بالإشعارات من إعدادات الجهاز لتفعيل التذكيرات.'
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
        radius: Math.max(1, addr.radius),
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
   * Updates an existing address in SQLite and re-syncs registered geofences.
   */
  public async updateLocationAndSync(
    addressId: number,
    name: string,
    lat: number,
    lng: number,
    radius: number
  ): Promise<void> {
    updateAddress(addressId, name, lat, lng, radius);
    await this.syncGeofences();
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

  private buildExpoTrigger(
    config: ScheduleNotificationConfig
  ): Notifications.SchedulableNotificationTriggerInput | null {
    const androidChannel =
      Platform.OS === 'android'
        ? { channelId: ISTIGFAR_CHANNEL_ID }
        : {};

    const { trigger, type } = config;

    if (trigger instanceof Date) {
      if (Number.isNaN(trigger.getTime()) || trigger.getTime() <= Date.now()) {
        console.warn(
          '[NotificationService] Specific trigger date must be in the future:',
          trigger
        );
        return null;
      }

      return {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: trigger,
        ...androidChannel,
      };
    }

    if (type === 'interval' || isIntervalTrigger(trigger)) {
      if (!isIntervalTrigger(trigger)) {
        console.warn(
          '[NotificationService] Interval type requires a { seconds, repeats } trigger.'
        );
        return null;
      }

      if (!Number.isFinite(trigger.seconds) || trigger.seconds <= 0) {
        console.warn(
          '[NotificationService] Invalid interval seconds:',
          trigger.seconds
        );
        return null;
      }

      const repeats = trigger.repeats ?? false;
      const roundedSeconds = Math.round(trigger.seconds);
      // iOS UNTimeIntervalNotificationTrigger requires >= 60s when repeats is true
      const normalizedSeconds =
        Platform.OS === 'ios' && repeats
          ? Math.max(60, roundedSeconds)
          : Math.max(1, roundedSeconds);

      return {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: normalizedSeconds,
        repeats,
        ...androidChannel,
      };
    }

    const { hour, minute, repeats = true, weekday } = trigger;
    if (
      !Number.isInteger(hour) ||
      hour < 0 ||
      hour > 23 ||
      !Number.isInteger(minute) ||
      minute < 0 ||
      minute > 59
    ) {
      console.warn(
        '[NotificationService] Invalid time trigger values:',
        hour,
        minute
      );
      return null;
    }

    if (!repeats) {
      return {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: computeNextDateForTime(hour, minute),
        ...androidChannel,
      };
    }

    if (weekday !== undefined) {
      if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
        console.warn(
          '[NotificationService] Invalid weekday value (expected 1-7):',
          weekday
        );
        return null;
      }

      return {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday,
        hour,
        minute,
        ...androidChannel,
      };
    }

    return {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      ...androidChannel,
    };
  }

  private configureNotificationHandler(): void {
    if (this.handlerConfigured) {
      return;
    }

    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        priority: Notifications.AndroidNotificationPriority.MAX,
      }),
    });
    this.handlerConfigured = true;
  }

  private async configureAndroidChannelAsync(): Promise<Notifications.NotificationChannel | null> {
    if (Platform.OS !== 'android') {
      return null;
    }

    return Notifications.setNotificationChannelAsync(ISTIGFAR_CHANNEL_ID, {
      name: ISTIGFAR_CHANNEL_NAME,
      importance: Notifications.AndroidImportance.MAX,
      lightColor: PRIMARY_NOTIFICATION_COLOR,
      vibrationPattern: [0, 250, 250, 250],
      sound: 'default',
      enableLights: true,
      enableVibrate: true,
      showBadge: true,
    });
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
