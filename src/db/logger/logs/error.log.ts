import { db } from '../../database';

/**
 * Persists an error entry into the `Error_logs` table without throwing on DB failure.
 */
export function insertError(error: unknown, source?: string): number | null {
  let message: string;
  if (error instanceof Error) {
    const base = error.name
      ? `${error.name}: ${error.message}`
      : error.message;
    if (!error.stack) {
      message = base;
    } else {
      message = error.stack.startsWith(base)
        ? error.stack
        : `${base}\n${error.stack}`;
    }
  } else if (typeof error === 'string') {
    message = error;
  } else if (error === undefined) {
    message = 'undefined';
  } else {
    try {
      message = JSON.stringify(error) ?? String(error);
    } catch {
      message = String(error);
    }
  }

  const trimmedSource = source?.trim();
  const normalizedSource =
    trimmedSource && trimmedSource.length > 0 ? trimmedSource : null;
  const timestamp = new Date().toISOString();

  try {
    const result = db.runSync(
      'INSERT INTO "Error_logs" ("Error", "source", "date") VALUES (?, ?, ?)',
      [message, normalizedSource, timestamp]
    );
    return result.lastInsertRowId;
  } catch (dbError) {
    console.error('[Error_logs] Failed to insert error row:', dbError);
    return null;
  }
}
