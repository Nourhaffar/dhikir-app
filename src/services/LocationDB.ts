import { db } from '../db/database';

export interface Address {
  address_id: number;
  longitude: number;
  latitude: number;
  name: string;
  radius: number;
}

export interface Notification {
  notification_id: number;
  notification_type: number;
  text: string | null;
}

export interface AddressWithNotificationCount {
  address_id: number;
  name: string;
  latitude: number;
  longitude: number;
  radius: number;
  notificationCount: number;
}

/**
 * Inserts a new geographic address into `address` and returns its generated `address_id`.
 */
export function addAddress(
  name: string,
  lat: number,
  lng: number,
  radius: number
): number {
  const result = db.runSync(
    'INSERT INTO address (name, latitude, longitude, radius) VALUES (?, ?, ?, ?)',
    [name.trim(), lat, lng, radius]
  );
  return result.lastInsertRowId;
}

/**
 * Fetches all saved geofence addresses.
 */
export function getAllAddresses(): Address[] {
  return db.getAllSync<Address>(
    'SELECT address_id, longitude, latitude, name, radius FROM address'
  );
}

/**
 * Fetches a single saved address by its ID, or `null` if not found.
 */
export function getAddressById(addressId: number): Address | null {
  return db.getFirstSync<Address>(
    'SELECT address_id, longitude, latitude, name, radius FROM address WHERE address_id = ?',
    [addressId]
  );
}

/**
 * Updates an existing geographic address in `address`.
 */
export function updateAddress(
  addressId: number,
  name: string,
  lat: number,
  lng: number,
  radius: number
): void {
  db.runSync(
    'UPDATE address SET name = ?, latitude = ?, longitude = ?, radius = ? WHERE address_id = ?',
    [name.trim(), lat, lng, radius, addressId]
  );
}

/**
 * Deletes an address by ID (cascades to `address_to_notification`).
 */
export function deleteAddress(addressId: number): void {
  db.runSync('DELETE FROM address WHERE address_id = ?', [addressId]);
}

/**
 * Links an existing notification to an address if not already linked.
 */
export function linkNotificationToAddress(
  addressId: number,
  notificationId: number
): void {
  const existing = db.getFirstSync<{ address_to_notification_id: number }>(
    'SELECT address_to_notification_id FROM address_to_notification WHERE address_id = ? AND notification_id = ?',
    [addressId, notificationId]
  );
  if (existing) {
    return;
  }

  db.runSync(
    'INSERT INTO address_to_notification (address_id, notification_id) VALUES (?, ?)',
    [addressId, notificationId]
  );
}

/**
 * Unlinks a notification from an address.
 */
export function unlinkNotificationFromAddress(
  addressId: number,
  notificationId: number
): void {
  db.runSync(
    'DELETE FROM address_to_notification WHERE address_id = ? AND notification_id = ?',
    [addressId, notificationId]
  );
}

/**
 * Returns all active notifications linked to a given address along with their Arabic Azkar text.
 */
export function getNotificationsForAddress(addressId: number): Notification[] {
  return db.getAllSync<Notification>(
    `SELECT n.notification_id, n.notification_type, a.content as text
     FROM notification n
     JOIN address_to_notification atn ON n.notification_id = atn.notification_id
     LEFT JOIN azkar_description a ON n.azkar_id = a.azkar_id
     WHERE atn.address_id = ? AND n.status = 1 AND (a.language = 0 OR a.language IS NULL)`,
    [addressId]
  );
}

/**
 * Returns all saved addresses together with the count of linked notifications.
 */
export function getAddressesWithNotificationCount(): AddressWithNotificationCount[] {
  return db.getAllSync<AddressWithNotificationCount>(
    `SELECT a.address_id, a.name, a.latitude, a.longitude, a.radius, COUNT(atn.notification_id) as notificationCount
     FROM address a
     LEFT JOIN address_to_notification atn ON a.address_id = atn.address_id
     GROUP BY a.address_id`
  );
}
