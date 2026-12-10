import * as SQLite from 'expo-sqlite';
import { APP_CONFIG } from '../config/devConfig';
import { seedIfEmpty } from './seed';

const DB_NAME = 'dhikr.db';

interface TableNameRow {
  name: string;
}

interface TableColumnRow {
  name: string;
}

const CREATE_SCHEMA_SQL = `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  -- 1. Categories
  CREATE TABLE IF NOT EXISTS "category" (
    "category_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "name" TEXT,
    "is_daily" INTEGER DEFAULT 0
  );

  -- 2. Azkar Master
  CREATE TABLE IF NOT EXISTS "azkar" (
    "azkar_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "name" TEXT
  );

  -- 3. Azkar Content (Text)
  CREATE TABLE IF NOT EXISTS "azkar_description" (
    "azkar_description_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "azkar_id" INTEGER,
    "language" INTEGER DEFAULT 0,
    "content" TEXT,
    FOREIGN KEY ("azkar_id") REFERENCES "azkar"("azkar_id") ON DELETE CASCADE
  );

  -- 4. Linking Categories and Azkar
  CREATE TABLE IF NOT EXISTS "azkar_to_category" (
    "azkar_to_category_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "azkar_id" INTEGER,
    "category_id" INTEGER,
    "count" INTEGER DEFAULT 1,
    FOREIGN KEY ("azkar_id") REFERENCES "azkar"("azkar_id") ON DELETE CASCADE,
    FOREIGN KEY ("category_id") REFERENCES "category"("category_id") ON DELETE CASCADE
  );

  -- 5. Logs for Tracking Progress
  CREATE TABLE IF NOT EXISTS "azkar_strict_log" (
    "azkar_strict_log_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "log_type" TEXT,
    "type_id" INTEGER,
    "date_added" DATETIME DEFAULT CURRENT_TIMESTAMP,
    "count" INTEGER DEFAULT 1
  );

  -- 6. App Settings & Analysis
  CREATE TABLE IF NOT EXISTS "app_settings" (
    "key" TEXT PRIMARY KEY,
    "value" TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "app_analyse" (
    "app_analyse_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME DEFAULT CURRENT_TIMESTAMP,
    "key" TEXT,
    "value" TEXT
  );

  -- 7. Notifications & Location
  CREATE TABLE IF NOT EXISTS "notification" (
    "notification_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "azkar_id" INTEGER,
    "notification_type" INTEGER DEFAULT 1,
    "status" BOOLEAN DEFAULT 1,
    FOREIGN KEY ("azkar_id") REFERENCES "azkar"("azkar_id") ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS "address" (
    "address_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "longitude" REAL,
    "latitude" REAL,
    "name" TEXT,
    "radius" INTEGER DEFAULT 200
  );

  CREATE TABLE IF NOT EXISTS "address_to_notification" (
    "address_to_notification_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "notification_id" INTEGER,
    "address_id" INTEGER,
    FOREIGN KEY ("notification_id") REFERENCES "notification"("notification_id") ON DELETE CASCADE,
    FOREIGN KEY ("address_id") REFERENCES "address"("address_id") ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS "Error_logs" (
    "Error_logs_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "Error" TEXT,
    "source" TEXT,
    "date" DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  -- Scheduled UI Reminders (used by useReminders store & NotificationManagementScreen)
  CREATE TABLE IF NOT EXISTS "reminders" (
    "id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "zikr_id" INTEGER,
    "zikr_text" TEXT NOT NULL,
    "trigger_type" TEXT NOT NULL,
    "time" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "address" TEXT,
    "sound" TEXT NOT NULL,
    "enabled" INTEGER NOT NULL DEFAULT 1,
    "icon_type" TEXT NOT NULL DEFAULT 'spa',
    "tone" TEXT NOT NULL DEFAULT 'primary'
  );
`;

/**
 * Opens `dhikr.db`. When `APP_CONFIG.RESET_DATABASE_ON_STARTUP` is true,
 * deletes any existing database file on disk first so development restarts
 * start with a clean SQLite file.
 */
function openDatabase(): SQLite.SQLiteDatabase {
  if (APP_CONFIG.RESET_DATABASE_ON_STARTUP) {
    try {
      SQLite.deleteDatabaseSync(DB_NAME);
    } catch {
      // Ignore if the file does not exist yet or cannot be deleted before opening;
      // initDatabase() drops all user tables before recreating the schema.
    }
  }

  const database = SQLite.openDatabaseSync(DB_NAME);
  database.execSync('PRAGMA foreign_keys = ON;');
  return database;
}

export const db = openDatabase();

export interface CategoryRow {
  category_id: number;
  name: string;
  is_daily: number;
}

export interface NewZikrInput {
  title: string;
  text: string;
  category: string;
  count?: number;
  is_daily?: number;
}

/**
 * Checks whether an existing `dhikr.db` on disk uses the pre-refactor schema
 * (e.g., restored via Android Auto Backup without `category.is_daily`,
 * `azkar.name`, or `azkar_to_category`).
 */
function hasLegacySchema(): boolean {
  const categoryColumns = db.getAllSync<TableColumnRow>(
    'PRAGMA table_info("category")'
  );
  if (
    categoryColumns.length > 0 &&
    !categoryColumns.some((col) => col.name === 'is_daily')
  ) {
    return true;
  }

  const azkarColumns = db.getAllSync<TableColumnRow>(
    'PRAGMA table_info("azkar")'
  );
  if (
    azkarColumns.length > 0 &&
    !azkarColumns.some((col) => col.name === 'name')
  ) {
    return true;
  }

  if (categoryColumns.length > 0) {
    const linkTable = db.getFirstSync<TableNameRow>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'azkar_to_category'"
    );
    if (!linkTable) {
      return true;
    }
  }

  return false;
}

function dropAllUserTables(): void {
  db.execSync('PRAGMA foreign_keys = OFF;');

  const existingTables = db.getAllSync<TableNameRow>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
  );
  for (const table of existingTables) {
    const escapedName = table.name.replace(/"/g, '""');
    db.execSync(`DROP TABLE IF EXISTS "${escapedName}";`);
  }
}

export function initDatabase(): void {
  if (APP_CONFIG.RESET_DATABASE_ON_STARTUP || hasLegacySchema()) {
    dropAllUserTables();
  }

  db.execSync(CREATE_SCHEMA_SQL);
  db.execSync('PRAGMA foreign_keys = ON;');
  seedIfEmpty();
}

export function setAppAnalyseValue(
  date: string,
  key: string,
  value: string
): void {
  db.withTransactionSync(() => {
    const updateResult = db.runSync(
      'UPDATE app_analyse SET value = ? WHERE date = ? AND key = ?',
      [value, date, key]
    );
    if (updateResult.changes === 0) {
      db.runSync(
        'INSERT INTO app_analyse (date, key, value) VALUES (?, ?, ?)',
        [date, key, value]
      );
    }
  });
}

export function insertZikr({
  title,
  text,
  category,
  count = 1,
  is_daily = 0,
}: NewZikrInput): number {
  const trimmedTitle = title.trim();
  const trimmedText = text.trim();
  const trimmedCategory = category.trim();

  let createdAzkarId = 0;

  db.withTransactionSync(() => {
    const existingCategory = db.getFirstSync<{
      category_id: number;
      is_daily: number;
    }>('SELECT category_id, is_daily FROM category WHERE name = ?', [
      trimmedCategory,
    ]);

    let categoryId: number;
    let effectiveIsDaily: boolean;
    if (existingCategory) {
      categoryId = existingCategory.category_id;
      effectiveIsDaily = existingCategory.is_daily === 1;
    } else {
      const normalizedIsDaily = is_daily === 1 ? 1 : 0;
      const catResult = db.runSync(
        'INSERT INTO category (name, is_daily) VALUES (?, ?)',
        [trimmedCategory, normalizedIsDaily]
      );
      categoryId = catResult.lastInsertRowId;
      effectiveIsDaily = normalizedIsDaily === 1;
    }

    const azkarResult = db.runSync('INSERT INTO azkar (name) VALUES (?)', [
      trimmedTitle.length > 0 ? trimmedTitle : null,
    ]);
    createdAzkarId = azkarResult.lastInsertRowId;

    // Arabic language (0) by default
    db.runSync(
      'INSERT INTO azkar_description (azkar_id, language, content) VALUES (?, ?, ?)',
      [createdAzkarId, 0, trimmedText]
    );

    const targetCount = effectiveIsDaily
      ? Math.max(1, Math.floor(count))
      : null;
    db.runSync(
      'INSERT INTO azkar_to_category (azkar_id, category_id, count) VALUES (?, ?, ?)',
      [createdAzkarId, categoryId, targetCount]
    );
  });

  return createdAzkarId;
}
