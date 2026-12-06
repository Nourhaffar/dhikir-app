import * as SQLite from 'expo-sqlite';
import { seedIfEmpty } from './seed';

const DB_NAME = 'dhikr.db';

interface TableNameRow {
  name: string;
}

const CREATE_SCHEMA_SQL = `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS "azkar" (
    "azkar_id" INTEGER,
    "category_id" INTEGER NOT NULL,
    "count" INTEGER NOT NULL,
    "is_daily" INTEGER,
    "checked" BOOLEAN DEFAULT 0,
    "current_progress" INTEGER DEFAULT 0,
    PRIMARY KEY("azkar_id")
  );

  CREATE TABLE IF NOT EXISTS "app_settings" (
    "key" TEXT,
    "value" TEXT NOT NULL,
    PRIMARY KEY("key")
  );

  CREATE TABLE IF NOT EXISTS "category" (
    "category_id" INTEGER NOT NULL,
    "name" TEXT,
    "language" INTEGER,
    PRIMARY KEY("category_id")
  );

  CREATE TABLE IF NOT EXISTS "azkar_description" (
    "azkar_description_id" INTEGER NOT NULL,
    "name" TEXT,
    "language" INTEGER,
    "azkar_id" INTEGER,
    "content" TEXT,
    PRIMARY KEY("azkar_description_id"),
    FOREIGN KEY ("azkar_id") REFERENCES "azkar"("azkar_id") ON UPDATE NO ACTION ON DELETE NO ACTION
  );

  CREATE TABLE IF NOT EXISTS "app_analyse" (
    "app_analyse_id" INTEGER NOT NULL,
    "date" DATETIME,
    "key" TEXT,
    "value" TEXT,
    PRIMARY KEY("app_analyse_id")
  );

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

  CREATE TABLE IF NOT EXISTS "address" (
    "address_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "longitude" REAL NOT NULL,
    "latitude" REAL NOT NULL,
    "name" TEXT NOT NULL,
    "radius" INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "notification" (
    "notification_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "azkar_id" INTEGER,
    "notification_type" INTEGER NOT NULL DEFAULT 0,
    "status" BOOLEAN DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS "address_to_notification" (
    "address_to_notification_id" INTEGER PRIMARY KEY AUTOINCREMENT,
    "notification_id" INTEGER NOT NULL,
    "address_id" INTEGER NOT NULL,
    FOREIGN KEY ("notification_id") REFERENCES "notification"("notification_id") ON DELETE CASCADE,
    FOREIGN KEY ("address_id") REFERENCES "address"("address_id") ON DELETE CASCADE
  );
`;

/**
 * Deletes any existing `dhikr.db` on disk and opens a fresh database handle
 * so development restarts never conflict with an older SQLite schema.
 */
function openFreshDatabase(): SQLite.SQLiteDatabase {
  try {
    SQLite.deleteDatabaseSync(DB_NAME);
  } catch {
    // Ignore if the file does not exist yet or cannot be deleted before opening;
    // initDatabase() drops all user tables before recreating the schema.
  }

  return SQLite.openDatabaseSync(DB_NAME);
}

export const db = openFreshDatabase();

export interface CategoryRow {
  category_id: number;
  name: string;
  language: number;
}

export interface NewZikrInput {
  title: string;
  text: string;
  virtue?: string | null;
  category: string;
  count?: number;
}

/**
 * Drops all existing user tables, recreates the SQLite schema from scratch,
 * and seeds initial Azkar data.
 */
export function initDatabase(): void {
  db.execSync('PRAGMA foreign_keys = OFF;');

  const existingTables = db.getAllSync<TableNameRow>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
  );
  for (const table of existingTables) {
    const escapedName = table.name.replace(/"/g, '""');
    db.execSync(`DROP TABLE IF EXISTS "${escapedName}";`);
  }

  db.execSync(CREATE_SCHEMA_SQL);
  seedIfEmpty();
}

/**
 * Updates an existing `app_analyse` row for `(date, key)` or inserts one if absent.
 */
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

/**
 * Inserts a custom zikr into `category` (if needed), `azkar`, and `azkar_description`
 * in foreign-key safe order and returns the new `azkar_id`.
 */
export function insertZikr({
  title,
  text,
  category,
  count = 1,
}: NewZikrInput): number {
  const trimmedTitle = title.trim();
  const trimmedText = text.trim();
  const trimmedCategory = category.trim();

  let createdAzkarId = 0;

  db.withTransactionSync(() => {
    const existingCategory = db.getFirstSync<{ category_id: number }>(
      'SELECT category_id FROM category WHERE name = ? AND language = 0',
      [trimmedCategory]
    );

    let categoryId: number;
    if (existingCategory) {
      categoryId = existingCategory.category_id;
    } else {
      const catResult = db.runSync(
        'INSERT INTO category (name, language) VALUES (?, ?)',
        [trimmedCategory, 0]
      );
      categoryId = catResult.lastInsertRowId;
    }

    const azkarResult = db.runSync(
      'INSERT INTO azkar (category_id, count, is_daily) VALUES (?, ?, ?)',
      [categoryId, count, 1]
    );
    createdAzkarId = azkarResult.lastInsertRowId;

    db.runSync(
      'INSERT INTO azkar_description (azkar_id, content, name, language) VALUES (?, ?, ?, ?)',
      [
        createdAzkarId,
        trimmedText,
        trimmedTitle.length > 0 ? trimmedTitle : null,
        0,
      ]
    );
  });

  return createdAzkarId;
}
