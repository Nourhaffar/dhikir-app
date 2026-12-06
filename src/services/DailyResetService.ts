import { db } from '../db/database';
import { useAzkarStore } from '../store/useAzkarStore';

const LAST_RESET_DATE_KEY = 'last_daily_reset_date';

interface SettingValueRow {
  value: string;
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Resets Azkar daily completion (`checked` and `current_progress`) in SQLite
 * and clears the transient `useAzkarStore` progress cache once per calendar day.
 */
export function checkAndResetDaily(): boolean {
  const today = getTodayDateString();
  const row = db.getFirstSync<SettingValueRow>(
    'SELECT value FROM app_settings WHERE key = ?',
    [LAST_RESET_DATE_KEY]
  );

  if (row?.value === today) {
    return false;
  }

  db.withTransactionSync(() => {
    db.runSync('UPDATE azkar SET checked = 0, current_progress = 0');
    db.runSync(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [LAST_RESET_DATE_KEY, today]
    );
  });

  useAzkarStore.getState().resetProgress();
  return true;
}
