import {
  insertAzkarStrictLog,
  type AzkarStrictLogType,
} from './logs/azkar_strict_log.log';
import { insertError as insertErrorLog } from './logs/error.log';

/**
 * Inserts a progress log entry into `azkar_strict_log`.
 */
export function insertLog(logType: AzkarStrictLogType, typeId: number, count = 1): number | null {
  return insertAzkarStrictLog(logType, typeId, count);
}

/**
 * Inserts an error entry into `Error_logs`.
 */
export function insertError(error: unknown, source?: string): number | null {
  return insertErrorLog(error, source);
}

export type { AzkarStrictLogType };
