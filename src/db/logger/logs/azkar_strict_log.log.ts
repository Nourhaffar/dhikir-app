import { db } from '../../database';

export type AzkarStrictLogType = 'azkar' | 'category' | (string & {});

/**
 * Inserts a progress log entry into the `azkar_strict_log` table.
 * Returns the inserted row ID, or `null` if the insert fails.
 */
export function insertAzkarStrictLog(
  logType: AzkarStrictLogType,
  typeId: number,
  count = 1
): number | null {
  const normalizedLogType = logType.trim();
  const normalizedCount = Number.isFinite(count)
    ? Math.max(1, Math.floor(count))
    : 1;

  try {
    const result = db.runSync(
      'INSERT INTO "azkar_strict_log" ("log_type", "type_id", "count") VALUES (?, ?, ?)',
      [normalizedLogType, typeId, normalizedCount]
    );
    return result.lastInsertRowId;
  } catch (dbError) {
    console.error('[azkar_strict_log] Failed to insert log row:', dbError);
    return null;
  }
}
