import { db } from '../db/database';
import { toArabicDigits } from '../utils/arabicDigits';

interface SumRow {
  total: number;
}

interface CategoryDailyRow {
  is_daily: number;
}

interface CategoryAzkarTargetRow {
  azkar_id: number;
  target_count: number | null;
}

interface StrictLogJoinedRow {
  azkar_strict_log_id: number;
  log_type: string | null;
  type_id: number | null;
  date_added: string | null;
  count: number | null;
  azkar_name: string | null;
  azkar_content: string | null;
  category_id: number | null;
  target_count: number | null;
  category_name: string | null;
  is_daily: number | null;
}

interface QuickTasbihJoinedRow {
  azkar_id: number;
  category_id: number;
  name: string | null;
  content: string;
  target_count: number | null;
  is_daily: number;
}

export interface CategoryProgressDetails {
  completed: number;
  total: number;
  percentage: number;
}

export type StrictLogPeriod = 'today' | 'week' | 'older';
export type StrictLogStatus = 'done' | 'progress';

export interface StrictLogSession {
  id: string;
  logType: string;
  typeId: number;
  categoryId: number | null;
  title: string;
  categoryName: string | null;
  count: number;
  targetCount: number | null;
  isDaily: boolean;
  dayLabel: string;
  timeLabel: string;
  localDateKey: string;
  period: StrictLogPeriod;
  status: StrictLogStatus;
  timestampMs: number;
}

export interface StrictLogSummary {
  todayTotal: number;
  todaySessionsCount: number;
  weekTotal: number;
  streakDays: number;
  sessions: StrictLogSession[];
}

export interface QuickTasbihOption {
  azkar_id: number;
  category_id: number;
  title: string;
  content: string;
  targetCount: number | null;
  isDaily: boolean;
}

const SESSION_GAP_MS = 15 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const ARABIC_WEEKDAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
] as const;

function parseStrictLogDate(raw: string | null): Date {
  if (!raw) {
    return new Date();
  }
  const trimmed = raw.trim();
  // SQLite CURRENT_TIMESTAMP produces UTC "YYYY-MM-DD HH:MM:SS"
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed.replace(' ', 'T')}Z`
    : trimmed;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getLocalDayDiff(fromDate: Date, toDate: Date): number {
  const fromUtcDay = Date.UTC(
    fromDate.getFullYear(),
    fromDate.getMonth(),
    fromDate.getDate()
  );
  const toUtcDay = Date.UTC(
    toDate.getFullYear(),
    toDate.getMonth(),
    toDate.getDate()
  );
  return Math.round((toUtcDay - fromUtcDay) / MS_PER_DAY);
}

function formatArabicTime12h(date: Date): string {
  const hour24 = date.getHours();
  const minute = date.getMinutes();
  const period = hour24 >= 12 ? 'م' : 'ص';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const minText = String(minute).padStart(2, '0');
  return `${toArabicDigits(hour12)}:${toArabicDigits(minText)} ${period}`;
}

function formatSessionDayLabel(date: Date, diffDays: number): string {
  if (diffDays <= 0) {
    return 'اليوم';
  }
  if (diffDays === 1) {
    return 'أمس';
  }
  if (diffDays < 7) {
    return ARABIC_WEEKDAYS[date.getDay()];
  }
  return `${toArabicDigits(date.getDate())}/${toArabicDigits(date.getMonth() + 1)}`;
}

function resolveLogTitle(row: StrictLogJoinedRow, logType: string): string {
  const trimmedName = row.azkar_name?.trim();
  if (trimmedName) {
    return trimmedName;
  }

  const trimmedContent = row.azkar_content?.trim();
  if (trimmedContent) {
    return trimmedContent.length > 36
      ? `${trimmedContent.slice(0, 35).trimEnd()}…`
      : trimmedContent;
  }

  if (logType === 'istigfar') {
    return 'أستغفر الله العظيم';
  }
  if (logType === 'salawat') {
    return 'الصلاة على النبي ﷺ';
  }
  return 'ذكر وتسبيح';
}

/**
 * Records a single dhikr tap in `azkar_strict_log` for both the zikr and its category.
 */
export function incrementAzkar(
  azkar_id: number,
  category_id: number,
  _target_count: number
): void {
  db.withTransactionSync(() => {
    db.runSync(
      "INSERT INTO azkar_strict_log (log_type, type_id, count) VALUES ('azkar', ?, 1)",
      [azkar_id]
    );
    db.runSync(
      "INSERT INTO azkar_strict_log (log_type, type_id, count) VALUES ('category', ?, 1)",
      [category_id]
    );
  });
}

/**
 * Computes the current progress count for a zikr from `azkar_strict_log`,
 * capped at `target_count`. Daily categories count logs since local midnight;
 * general categories count all-time logs.
 */
export function getAzkarProgress(
  azkar_id: number,
  _category_id: number,
  target_count: number,
  is_daily: boolean
): number {
  const row = is_daily
    ? db.getFirstSync<SumRow>(
        `SELECT COALESCE(SUM(count), 0) AS total
         FROM azkar_strict_log
         WHERE log_type = 'azkar'
           AND type_id = ?
           AND date_added >= datetime('now', 'localtime', 'start of day', 'utc')`,
        [azkar_id]
      )
    : db.getFirstSync<SumRow>(
        `SELECT COALESCE(SUM(count), 0) AS total
         FROM azkar_strict_log
         WHERE log_type = 'azkar'
           AND type_id = ?`,
        [azkar_id]
      );

  if (target_count <= 0) {
    return 0;
  }

  const rawTotal = row?.total ?? 0;
  return Math.max(0, Math.min(rawTotal, target_count));
}

/**
 * Returns completed count, total azkar count, and completion percentage (0-100)
 * for a category based on `azkar_strict_log`.
 */
export function getCategoryProgressDetails(
  category_id: number
): CategoryProgressDetails {
  const category = db.getFirstSync<CategoryDailyRow>(
    'SELECT is_daily FROM category WHERE category_id = ?',
    [category_id]
  );
  if (!category) {
    return { completed: 0, total: 0, percentage: 0 };
  }

  const items = db.getAllSync<CategoryAzkarTargetRow>(
    'SELECT azkar_id, count AS target_count FROM azkar_to_category WHERE category_id = ?',
    [category_id]
  );
  if (items.length === 0) {
    return { completed: 0, total: 0, percentage: 0 };
  }

  const isDaily = category.is_daily === 1;
  if (!isDaily) {
    return { completed: 0, total: items.length, percentage: 0 };
  }

  let completed = 0;
  for (const item of items) {
    const targetCount = item.target_count ?? 1;
    const progress = getAzkarProgress(
      item.azkar_id,
      category_id,
      targetCount,
      true
    );
    if (progress >= targetCount) {
      completed += 1;
    }
  }

  const percentage = Math.round((completed / items.length) * 100);
  return { completed, total: items.length, percentage };
}

/**
 * Returns the completion percentage (0-100) of azkar in a category.
 */
export function getCategoryProgress(category_id: number): number {
  return getCategoryProgressDetails(category_id).percentage;
}

/**
 * Aggregates `azkar_strict_log` entries (excluding mirrored `category` rows)
 * into chronological dhikr sessions along with daily, weekly, and streak KPIs.
 */
export function getStrictLogSummary(now: Date = new Date()): StrictLogSummary {
  const rows = db.getAllSync<StrictLogJoinedRow>(
    `SELECT
       l.azkar_strict_log_id,
       l.log_type,
       l.type_id,
       l.date_added,
       COALESCE(l.count, 1) AS count,
       a.name AS azkar_name,
       CASE
         WHEN l.log_type = 'azkar' THEN (
           SELECT d.content
           FROM azkar_description d
           WHERE d.azkar_id = l.type_id AND d.language = 0
           ORDER BY d.azkar_description_id ASC
           LIMIT 1
         )
         ELSE NULL
       END AS azkar_content,
       CASE
         WHEN l.log_type = 'azkar' THEN (
           SELECT atc.category_id
           FROM azkar_to_category atc
           WHERE atc.azkar_id = l.type_id
           ORDER BY atc.azkar_to_category_id ASC
           LIMIT 1
         )
         ELSE NULL
       END AS category_id,
       CASE
         WHEN l.log_type = 'azkar' THEN (
           SELECT atc.count
           FROM azkar_to_category atc
           WHERE atc.azkar_id = l.type_id
           ORDER BY atc.azkar_to_category_id ASC
           LIMIT 1
         )
         ELSE NULL
       END AS target_count,
       CASE
         WHEN l.log_type = 'azkar' THEN (
           SELECT c.name
           FROM azkar_to_category atc
           JOIN category c ON c.category_id = atc.category_id
           WHERE atc.azkar_id = l.type_id
           ORDER BY atc.azkar_to_category_id ASC
           LIMIT 1
         )
         ELSE NULL
       END AS category_name,
       CASE
         WHEN l.log_type = 'azkar' THEN (
           SELECT c.is_daily
           FROM azkar_to_category atc
           JOIN category c ON c.category_id = atc.category_id
           WHERE atc.azkar_id = l.type_id
           ORDER BY atc.azkar_to_category_id ASC
           LIMIT 1
         )
         ELSE NULL
       END AS is_daily
     FROM azkar_strict_log l
     LEFT JOIN azkar a ON l.log_type = 'azkar' AND a.azkar_id = l.type_id
     WHERE COALESCE(l.log_type, 'azkar') != 'category'
     ORDER BY l.date_added ASC, l.azkar_strict_log_id ASC`
  );

  const todayKey = formatLocalDateKey(now);
  const dailyTotals = new Map<string, number>();
  const cumulativeByDayAndZikr = new Map<string, number>();

  interface SessionBuilder {
    id: string;
    logType: string;
    typeId: number;
    categoryId: number | null;
    title: string;
    categoryName: string | null;
    count: number;
    targetCount: number | null;
    isDaily: boolean;
    localDateKey: string;
    latestDate: Date;
    lastTimestampMs: number;
    diffDays: number;
    cumulativeAfterSession: number;
  }

  const activeSessionByKey = new Map<string, SessionBuilder>();
  const builtSessions: SessionBuilder[] = [];

  for (const row of rows) {
    const logType = row.log_type ?? 'azkar';
    const typeId = row.type_id ?? 0;
    const rowCount = Math.max(0, Number(row.count ?? 0));
    if (rowCount === 0) {
      continue;
    }

    const rowDate = parseStrictLogDate(row.date_added);
    const timestampMs = rowDate.getTime();
    const localDateKey = formatLocalDateKey(rowDate);
    const diffDays = getLocalDayDiff(rowDate, now);

    dailyTotals.set(
      localDateKey,
      (dailyTotals.get(localDateKey) ?? 0) + rowCount
    );

    const dayZikrKey = `${localDateKey}:${logType}:${typeId}`;
    const nextCumulative =
      (cumulativeByDayAndZikr.get(dayZikrKey) ?? 0) + rowCount;
    cumulativeByDayAndZikr.set(dayZikrKey, nextCumulative);

    const existing = activeSessionByKey.get(dayZikrKey);
    if (existing && timestampMs - existing.lastTimestampMs <= SESSION_GAP_MS) {
      existing.count += rowCount;
      existing.latestDate = rowDate;
      existing.lastTimestampMs = timestampMs;
      existing.cumulativeAfterSession = nextCumulative;
    } else {
      const created: SessionBuilder = {
        id: String(row.azkar_strict_log_id),
        logType,
        typeId,
        categoryId: row.category_id,
        title: resolveLogTitle(row, logType),
        categoryName: row.category_name,
        count: rowCount,
        targetCount: row.target_count,
        isDaily: row.is_daily === 1,
        localDateKey,
        latestDate: rowDate,
        lastTimestampMs: timestampMs,
        diffDays,
        cumulativeAfterSession: nextCumulative,
      };
      activeSessionByKey.set(dayZikrKey, created);
      builtSessions.push(created);
    }
  }

  const sessions: StrictLogSession[] = builtSessions
    .map((session) => {
      const period: StrictLogPeriod =
        session.diffDays <= 0
          ? 'today'
          : session.diffDays < 7
            ? 'week'
            : 'older';
      const hasTarget =
        session.targetCount !== null && session.targetCount > 0;
      const status: StrictLogStatus =
        !hasTarget || session.cumulativeAfterSession >= (session.targetCount ?? 0)
          ? 'done'
          : 'progress';

      return {
        id: session.id,
        logType: session.logType,
        typeId: session.typeId,
        categoryId: session.categoryId,
        title: session.title,
        categoryName: session.categoryName,
        count: session.count,
        targetCount: session.targetCount,
        isDaily: session.isDaily,
        dayLabel: formatSessionDayLabel(session.latestDate, session.diffDays),
        timeLabel: formatArabicTime12h(session.latestDate),
        localDateKey: session.localDateKey,
        period,
        status,
        timestampMs: session.lastTimestampMs,
      };
    })
    .sort((a, b) => b.timestampMs - a.timestampMs);

  const todayTotal = dailyTotals.get(todayKey) ?? 0;
  const todaySessionsCount = sessions.filter((s) => s.period === 'today').length;

  let weekTotal = 0;
  for (let offset = 0; offset < 7; offset += 1) {
    const target = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - offset
    );
    weekTotal += dailyTotals.get(formatLocalDateKey(target)) ?? 0;
  }

  let streakDays = 0;
  const yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1
  );
  const startOffset =
    todayTotal > 0
      ? 0
      : (dailyTotals.get(formatLocalDateKey(yesterday)) ?? 0) > 0
        ? 1
        : -1;

  if (startOffset >= 0) {
    for (let offset = startOffset; offset < 366; offset += 1) {
      const target = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - offset
      );
      if ((dailyTotals.get(formatLocalDateKey(target)) ?? 0) > 0) {
        streakDays += 1;
      } else {
        break;
      }
    }
  }

  return {
    todayTotal,
    todaySessionsCount,
    weekTotal,
    streakDays,
    sessions,
  };
}

/**
 * Loads quick tasbih/istigfar azkar options backed by real DB rows so quick
 * taps write directly to `azkar_strict_log`.
 */
export function getQuickTasbihOptions(): QuickTasbihOption[] {
  const rows = db.getAllSync<QuickTasbihJoinedRow>(
    `SELECT
       a.azkar_id,
       atc.category_id,
       a.name,
       d.content,
       atc.count AS target_count,
       c.is_daily
     FROM azkar a
     JOIN azkar_description d ON a.azkar_id = d.azkar_id AND d.language = 0
     JOIN azkar_to_category atc ON a.azkar_id = atc.azkar_id
     JOIN category c ON atc.category_id = c.category_id
     GROUP BY a.azkar_id
     ORDER BY
       CASE
         WHEN a.azkar_id = 22 THEN 0
         WHEN a.azkar_id = 3 THEN 1
         WHEN a.azkar_id = 20 THEN 2
         WHEN a.azkar_id = 26 THEN 3
         WHEN a.azkar_id = 21 THEN 4
         WHEN c.category_id = 6 THEN 5
         ELSE 10
       END ASC,
       a.azkar_id ASC
     LIMIT 8`
  );

  return rows.map((row) => ({
    azkar_id: row.azkar_id,
    category_id: row.category_id,
    title:
      row.name?.trim() ||
      (row.content.length > 32
        ? `${row.content.slice(0, 31).trimEnd()}…`
        : row.content),
    content: row.content,
    targetCount: row.target_count,
    isDaily: row.is_daily === 1,
  }));
}

/**
 * Deletes `azkar_strict_log` entries older than 1 year to limit database growth.
 */
export function cleanupOldLogs(): number {
  const result = db.runSync(
    "DELETE FROM azkar_strict_log WHERE date_added < datetime('now', '-1 year')"
  );
  return result.changes;
}

export const AzkarProgressService = {
  incrementAzkar,
  getAzkarProgress,
  getCategoryProgress,
  getCategoryProgressDetails,
  getStrictLogSummary,
  getQuickTasbihOptions,
  cleanupOldLogs,
};

export default AzkarProgressService;
