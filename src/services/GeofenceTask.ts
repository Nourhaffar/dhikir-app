import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { getAddressById, getNotificationsForAddress } from './LocationDB';

export const GEOFENCE_TASK_NAME = 'location-reminder-task';
export const GEOFENCE_REGION_IDENTIFIER = 'dhikr_geofence_region';
export const DEFAULT_ANDROID_CHANNEL_ID = 'istigfar-reminder';
export const REMINDERS_ANDROID_CHANNEL_ID = DEFAULT_ANDROID_CHANNEL_ID;
export const ISTIGFAR_CATEGORY_IDENTIFIER = 'istigfar_reminder';

const MAX_BODY_LENGTH = 200;

export interface GeofenceNotificationContent {
  title: string;
  body: string;
}

interface GeofenceTaskData {
  eventType: Location.LocationGeofencingEventType;
  region: Location.LocationRegion;
}

const DEFAULT_GEOFENCE_NOTIFICATION: GeofenceNotificationContent = {
  title: 'تذكير الذكر عند الوصول',
  body: 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ - رطّب لسانك بذكر الله.',
};

const geofenceContentRegistry = new Map<string, GeofenceNotificationContent>();

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Stores fallback notification title and body for non-database geofence regions.
 */
export function setGeofenceNotificationContent(
  regionIdentifier: string,
  content: GeofenceNotificationContent
): void {
  geofenceContentRegistry.set(regionIdentifier, content);
}

/**
 * Clears stored fallback notification metadata for a specific region or all regions.
 */
export function clearGeofenceNotificationContent(
  regionIdentifier?: string
): void {
  if (regionIdentifier) {
    geofenceContentRegistry.delete(regionIdentifier);
    return;
  }
  geofenceContentRegistry.clear();
}

/**
 * Background geofencing task registered at module load time.
 * Fetches linked Azkar notifications for the entered address and fires a local notification.
 */
TaskManager.defineTask<GeofenceTaskData>(
  GEOFENCE_TASK_NAME,
  async ({ data, error }) => {
    if (error) {
      console.error('[GeofenceTask] Background task error:', error.message);
      return;
    }

    if (!data || data.eventType !== Location.LocationGeofencingEventType.Enter) {
      return;
    }

    const regionKey = data.region.identifier;
    if (!regionKey) {
      return;
    }

    try {
      const addressId = Number(regionKey);
      if (Number.isInteger(addressId) && addressId > 0) {
        const notifications = getNotificationsForAddress(addressId);
        if (notifications.length === 0) {
          return;
        }

        const address = getAddressById(addressId);
        const addressName = address?.name?.trim() || 'موقع محفوظ';
        const firstText = truncateText(
          notifications[0].text?.trim() || 'رطّب لسانك بذكر الله.',
          MAX_BODY_LENGTH
        );
        const remainingCount = notifications.length - 1;
        const body =
          remainingCount > 0
            ? `${firstText}\nو ${remainingCount} تذكيرات أخرى`
            : firstText;

        const immediateTrigger: Notifications.NotificationTriggerInput =
          Platform.OS === 'android'
            ? { channelId: DEFAULT_ANDROID_CHANNEL_ID }
            : null;

        await Notifications.scheduleNotificationAsync({
          content: {
            title: `تذكير من موقع: ${addressName}`,
            body,
            color: '#0F5132',
            priority: Notifications.AndroidNotificationPriority.MAX,
            categoryIdentifier: ISTIGFAR_CATEGORY_IDENTIFIER,
            sound: 'default',
          },
          trigger: immediateTrigger,
        });
        return;
      }

      const fallbackContent =
        geofenceContentRegistry.get(regionKey) ??
        geofenceContentRegistry.get(GEOFENCE_REGION_IDENTIFIER) ??
        DEFAULT_GEOFENCE_NOTIFICATION;

      const immediateTrigger: Notifications.NotificationTriggerInput =
        Platform.OS === 'android'
          ? { channelId: DEFAULT_ANDROID_CHANNEL_ID }
          : null;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: fallbackContent.title,
          body: truncateText(fallbackContent.body, MAX_BODY_LENGTH),
          color: '#0F5132',
          priority: Notifications.AndroidNotificationPriority.MAX,
          categoryIdentifier: ISTIGFAR_CATEGORY_IDENTIFIER,
          sound: 'default',
        },
        trigger: immediateTrigger,
      });
    } catch (notificationError) {
      console.error(
        '[GeofenceTask] Failed to trigger local notification:',
        notificationError
      );
    }
  }
);
