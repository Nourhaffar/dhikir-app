import { create } from 'zustand';
import { db } from '../db/database';

interface SettingRow {
  key: string;
  value: string;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export interface AppSettingsMap {
  themeMode: ThemeMode;
  haptics: string;
  istigfarReminder: string;
  soundEnabled: string;
  istigfarReminderTime: string;
  salawatReminderTime: string;
  quietHoursEnabled: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  locationCity: string;
  locationLatitude: string;
  locationLongitude: string;
  [key: string]: string;
}

export const DEFAULT_APP_SETTINGS: AppSettingsMap = {
  themeMode: 'system',
  haptics: 'true',
  istigfarReminder: 'true',
  soundEnabled: 'false',
  istigfarReminderTime: '09:00',
  salawatReminderTime: '17:00',
  quietHoursEnabled: 'true',
  quietHoursStart: '22:00',
  quietHoursEnd: '04:00',
  locationCity: 'الرياض، المملكة العربية السعودية',
  locationLatitude: '24.7136',
  locationLongitude: '46.6753',
};

export interface SettingsState {
  themeMode: ThemeMode;
  haptics: string;
  istigfarReminder: string;
  soundEnabled: string;
  istigfarReminderTime: string;
  salawatReminderTime: string;
  quietHoursEnabled: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  locationCity: string;
  locationLatitude: string;
  locationLongitude: string;
  settings: AppSettingsMap;
  loadSettings: () => void;
  setSetting: (key: string, value: string) => void;
  setThemeMode: (themeMode: ThemeMode) => void;
}

function parseThemeMode(value: string | undefined): ThemeMode {
  if (value === 'light' || value === 'dark' || value === 'system') {
    return value;
  }
  return DEFAULT_APP_SETTINGS.themeMode;
}

function buildStateFromMap(map: AppSettingsMap): Pick<
  SettingsState,
  | 'themeMode'
  | 'haptics'
  | 'istigfarReminder'
  | 'soundEnabled'
  | 'istigfarReminderTime'
  | 'salawatReminderTime'
  | 'quietHoursEnabled'
  | 'quietHoursStart'
  | 'quietHoursEnd'
  | 'locationCity'
  | 'locationLatitude'
  | 'locationLongitude'
  | 'settings'
> {
  const themeMode = parseThemeMode(map.themeMode);
  const normalizedSettings: AppSettingsMap = {
    ...map,
    themeMode,
  };

  return {
    themeMode,
    haptics: normalizedSettings.haptics,
    istigfarReminder: normalizedSettings.istigfarReminder,
    soundEnabled: normalizedSettings.soundEnabled,
    istigfarReminderTime: normalizedSettings.istigfarReminderTime,
    salawatReminderTime: normalizedSettings.salawatReminderTime,
    quietHoursEnabled: normalizedSettings.quietHoursEnabled,
    quietHoursStart: normalizedSettings.quietHoursStart,
    quietHoursEnd: normalizedSettings.quietHoursEnd,
    locationCity: normalizedSettings.locationCity,
    locationLatitude: normalizedSettings.locationLatitude,
    locationLongitude: normalizedSettings.locationLongitude,
    settings: normalizedSettings,
  };
}

export const useSettings = create<SettingsState>((set, get) => ({
  ...buildStateFromMap(DEFAULT_APP_SETTINGS),

  loadSettings: () => {
    const rows = db.getAllSync<SettingRow>(
      'SELECT key, value FROM app_settings'
    );

    const merged: AppSettingsMap = { ...DEFAULT_APP_SETTINGS };
    for (const row of rows) {
      merged[row.key] = row.value;
    }

    set(buildStateFromMap(merged));
  },

  setSetting: (key, value) => {
    db.runSync(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value]
    );

    const nextMap: AppSettingsMap = {
      ...get().settings,
      [key]: value,
    };
    set(buildStateFromMap(nextMap));
  },

  setThemeMode: (themeMode) => {
    get().setSetting('themeMode', themeMode);
  },
}));

export default useSettings;
