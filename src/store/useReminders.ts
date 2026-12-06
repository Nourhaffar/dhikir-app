import { create } from 'zustand';
import { db } from '../db/database';
import { NotificationService } from '../services/NotificationService';

export type ReminderTriggerType = 'time' | 'address';
export type ReminderFrequency = 'daily' | 'hourly' | '3hours' | 'friday';
export type ReminderSound = 'fajr' | 'takbir' | 'silent';
export type ReminderIconType =
  | 'sun'
  | 'spa'
  | 'moon'
  | 'sparkles'
  | 'bedtime'
  | 'location';
export type ReminderTone = 'accent' | 'primary' | 'muted';

export interface ReminderItem {
  id: number;
  title: string;
  zikr_id: number | null;
  zikr_text: string;
  trigger_type: ReminderTriggerType;
  time: string;
  frequency: ReminderFrequency;
  address: string | null;
  sound: ReminderSound;
  enabled: boolean;
  icon_type: ReminderIconType;
  tone: ReminderTone;
}

export interface NewReminderInput {
  title: string;
  zikr_id: number | null;
  zikr_text: string;
  trigger_type: ReminderTriggerType;
  time: string;
  frequency: ReminderFrequency;
  address: string | null;
  sound: ReminderSound;
}

interface ReminderDbRow {
  id: number;
  title: string;
  zikr_id: number | null;
  zikr_text: string;
  trigger_type: string;
  time: string;
  frequency: string;
  address: string | null;
  sound: string;
  enabled: number;
  icon_type: string;
  tone: string;
}

function parseReminderRow(row: ReminderDbRow): ReminderItem {
  const triggerType: ReminderTriggerType =
    row.trigger_type === 'address' ? 'address' : 'time';
  const frequency: ReminderFrequency =
    row.frequency === 'hourly' ||
    row.frequency === '3hours' ||
    row.frequency === 'friday'
      ? row.frequency
      : 'daily';
  const sound: ReminderSound =
    row.sound === 'takbir' || row.sound === 'silent' ? row.sound : 'fajr';
  const iconType: ReminderIconType =
    row.icon_type === 'sun' ||
    row.icon_type === 'moon' ||
    row.icon_type === 'sparkles' ||
    row.icon_type === 'bedtime' ||
    row.icon_type === 'location'
      ? row.icon_type
      : 'spa';
  const tone: ReminderTone =
    row.tone === 'accent' || row.tone === 'muted' ? row.tone : 'primary';

  return {
    id: row.id,
    title: row.title,
    zikr_id: row.zikr_id,
    zikr_text: row.zikr_text,
    trigger_type: triggerType,
    time: row.time,
    frequency,
    address: row.address,
    sound,
    enabled: row.enabled === 1,
    icon_type: iconType,
    tone,
  };
}

function derivePresentationForReminder(
  input: NewReminderInput
): { icon_type: ReminderIconType; tone: ReminderTone } {
  if (input.trigger_type === 'address') {
    return { icon_type: 'location', tone: 'primary' };
  }
  const combined = `${input.title} ${input.zikr_text}`;
  if (combined.includes('صباح')) {
    return { icon_type: 'sun', tone: 'accent' };
  }
  if (combined.includes('مساء')) {
    return { icon_type: 'moon', tone: 'primary' };
  }
  if (combined.includes('نوم')) {
    return { icon_type: 'bedtime', tone: 'muted' };
  }
  if (combined.includes('النبي') || combined.includes('صلاة')) {
    return { icon_type: 'sparkles', tone: 'accent' };
  }
  return { icon_type: 'spa', tone: 'primary' };
}

function parseTimeParts(timeStr: string): { hour: number; minute: number } {
  const [hRaw, mRaw] = timeStr.split(':');
  const hour = Number(hRaw);
  const minute = Number(mRaw);
  return {
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 12,
    minute: Number.isInteger(minute) && minute >= 0 && minute <= 59 ? minute : 0,
  };
}

function reminderNotificationId(id: number): string {
  return `custom_reminder_${id}`;
}

async function syncReminderNotification(reminder: ReminderItem): Promise<void> {
  const notifId = reminderNotificationId(reminder.id);
  if (!reminder.enabled || reminder.trigger_type !== 'time') {
    await NotificationService.cancelNotification(notifId);
    return;
  }

  const { hour, minute } = parseTimeParts(reminder.time);
  await NotificationService.scheduleTimeBasedNotification(
    notifId,
    reminder.title,
    reminder.zikr_text,
    hour,
    minute
  );
}

export interface RemindersState {
  reminders: ReminderItem[];
  loadReminders: () => void;
  addReminder: (input: NewReminderInput) => ReminderItem;
  toggleReminder: (id: number) => void;
  deleteReminder: (id: number) => void;
}

export const useReminders = create<RemindersState>((set, get) => ({
  reminders: [],

  loadReminders: () => {
    const rows = db.getAllSync<ReminderDbRow>(
      'SELECT id, title, zikr_id, zikr_text, trigger_type, time, frequency, address, sound, enabled, icon_type, tone FROM reminders ORDER BY id ASC'
    );
    set({ reminders: rows.map(parseReminderRow) });
  },

  addReminder: (input) => {
    const presentation = derivePresentationForReminder(input);
    const trimmedTitle = input.title.trim();
    const result = db.runSync(
      'INSERT INTO reminders (title, zikr_id, zikr_text, trigger_type, time, frequency, address, sound, enabled, icon_type, tone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        trimmedTitle,
        input.zikr_id,
        input.zikr_text,
        input.trigger_type,
        input.time,
        input.frequency,
        input.address,
        input.sound,
        1,
        presentation.icon_type,
        presentation.tone,
      ]
    );

    const created: ReminderItem = {
      id: result.lastInsertRowId,
      title: trimmedTitle,
      zikr_id: input.zikr_id,
      zikr_text: input.zikr_text,
      trigger_type: input.trigger_type,
      time: input.time,
      frequency: input.frequency,
      address: input.address,
      sound: input.sound,
      enabled: true,
      icon_type: presentation.icon_type,
      tone: presentation.tone,
    };

    set((state) => ({ reminders: [...state.reminders, created] }));
    void syncReminderNotification(created);
    return created;
  },

  toggleReminder: (id) => {
    const current = get().reminders.find((r) => r.id === id);
    if (!current) {
      return;
    }

    const nextEnabled = !current.enabled;
    db.runSync('UPDATE reminders SET enabled = ? WHERE id = ?', [
      nextEnabled ? 1 : 0,
      id,
    ]);

    const updated: ReminderItem = { ...current, enabled: nextEnabled };
    set((state) => ({
      reminders: state.reminders.map((r) => (r.id === id ? updated : r)),
    }));
    void syncReminderNotification(updated);
  },

  deleteReminder: (id) => {
    db.runSync('DELETE FROM reminders WHERE id = ?', [id]);
    set((state) => ({
      reminders: state.reminders.filter((r) => r.id !== id),
    }));
    void NotificationService.cancelNotification(reminderNotificationId(id));
  },
}));

export default useReminders;
