// services/dataManager.ts
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import * as XLSX from 'xlsx';
import { UserStats, DailyRecord } from '../types';
import { CHALLENGE_START_DATE, CHALLENGE_DURATION_DAYS, MAX_SICK_PASSES } from '../constants';
import { computeStats } from './stats';

// ── DB Setup ──────────────────────────────────────────────────────────────────

const DB_PATH = path.join(process.cwd(), 'db');
if (!fs.existsSync(DB_PATH)) fs.mkdirSync(DB_PATH);

const db = new Database(path.join(DB_PATH, 'stride100.db'));

// WAL mode = multiple readers + one writer, no full-file locks
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    user_id     TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    avatar_url  TEXT,
    updated_at  INTEGER DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS daily_records (
    user_id      TEXT NOT NULL,
    date         TEXT NOT NULL,
    distance     REAL DEFAULT 0,
    is_completed INTEGER DEFAULT 0,
    activities   TEXT DEFAULT '[]',
    PRIMARY KEY (user_id, date),
    FOREIGN KEY (user_id) REFERENCES users(user_id)
  );

  CREATE TABLE IF NOT EXISTS sync_meta (
    user_id     TEXT PRIMARY KEY,
    last_sync   TEXT,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
  );

  -- Server-owned Strava OAuth tokens. access_token/refresh_token are stored
  -- ENCRYPTED (AES-256-GCM, see services/crypto.ts) — this layer only persists
  -- the opaque ciphertext strings it's handed. No FK to users: a token row is
  -- created at login, before the user has any leaderboard/sync rows.
  CREATE TABLE IF NOT EXISTS strava_tokens (
    athlete_id    TEXT PRIMARY KEY,
    access_token  TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    expires_at    INTEGER NOT NULL,
    scope         TEXT,
    updated_at    INTEGER DEFAULT (unixepoch())
  );

  -- Admin-editable runtime config (challenge dates). Key/value; unset keys fall
  -- back to constants.ts defaults (see services/config.ts).
  CREATE TABLE IF NOT EXISTS app_config (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// ── Migration: sick-pass columns on daily_records (additive, idempotent) ──────
// SQLite has no "ADD COLUMN IF NOT EXISTS", so guard on PRAGMA table_info.
//   status        'open' | 'completed' | 'sick' | 'missed' (settlement engine)
//   settled       1 once frozen at its cutoff — later syncs must not overwrite
//   admin_override 1 when an admin locked the status (settlement skips it)
{
  const cols = (
    db.prepare("PRAGMA table_info(daily_records)").all() as any[]
  ).map((c) => c.name);
  const addCol = (name: string, ddl: string) => {
    if (!cols.includes(name)) {
      db.exec(`ALTER TABLE daily_records ADD COLUMN ${ddl}`);
    }
  };
  addCol("status", "status TEXT DEFAULT 'open'");
  addCol("settled", "settled INTEGER DEFAULT 0");
  addCol("admin_override", "admin_override INTEGER DEFAULT 0");

  // Seed status for pre-existing rows so data isn't wrong before the settlement
  // engine (Step B) runs. Only flips completed rows; safe to re-run.
  db.exec(
    "UPDATE daily_records SET status = 'completed' WHERE is_completed = 1 AND status = 'open'",
  );
}

// ── Prepared Statements ───────────────────────────────────────────────────────

const stmtUpsertUser = db.prepare(`
  INSERT INTO users (user_id, name, avatar_url, updated_at)
  VALUES (@userId, @name, @avatarUrl, unixepoch())
  ON CONFLICT(user_id) DO UPDATE SET
    name       = excluded.name,
    avatar_url = COALESCE(NULLIF(excluded.avatar_url, ''), users.avatar_url),
    updated_at = unixepoch()
`);

const stmtUpsertRecord = db.prepare(`
  INSERT INTO daily_records (user_id, date, distance, is_completed, activities)
  VALUES (@userId, @date, @distance, @isCompleted, @activities)
  ON CONFLICT(user_id, date) DO UPDATE SET
    distance     = excluded.distance,
    is_completed = excluded.is_completed,
    activities   = excluded.activities
`);

const stmtUpsertSyncMeta = db.prepare(`
  INSERT INTO sync_meta (user_id, last_sync)
  VALUES (@userId, @lastSync)
  ON CONFLICT(user_id) DO UPDATE SET last_sync = excluded.last_sync
`);

const stmtUpsertTokens = db.prepare(`
  INSERT INTO strava_tokens (athlete_id, access_token, refresh_token, expires_at, scope, updated_at)
  VALUES (@athleteId, @accessToken, @refreshToken, @expiresAt, @scope, unixepoch())
  ON CONFLICT(athlete_id) DO UPDATE SET
    access_token  = excluded.access_token,
    refresh_token = excluded.refresh_token,
    expires_at    = excluded.expires_at,
    scope         = excluded.scope,
    updated_at    = unixepoch()
`);

const stmtGetTokens = db.prepare(
  `SELECT * FROM strava_tokens WHERE athlete_id = ?`,
);

const stmtDeleteTokens = db.prepare(
  `DELETE FROM strava_tokens WHERE athlete_id = ?`,
);

// ── Helpers ───────────────────────────────────────────────────────────────────

// Converts flat DB rows back into the UserStats shape your React app expects
const rowsToUserStats = (
  users: any[],
  records: any[],
  enforcementStartDate?: string,
): UserStats[] => {
  const recordMap: Record<string, Record<string, DailyRecord>> = {};

  records.forEach(r => {
    if (!recordMap[r.user_id]) recordMap[r.user_id] = {};
    recordMap[r.user_id][r.date] = {
      date: r.date,
      totalDistance: r.distance,
      isCompleted: r.is_completed === 1,
      activities: JSON.parse(r.activities || '[]'),
      status: r.status ?? undefined,
    };
  });

  return users.map(u => {
    const dailyRecords = recordMap[u.user_id] || {};
    // Shared calculator — same streak/completion math as the activity path.
    // Enforcement date gates streak/sick to the live zone (display-only before).
    const stats = computeStats(dailyRecords, undefined, enforcementStartDate);

    return {
      userId: u.user_id,
      name: u.name,
      avatarUrl: u.avatar_url,
      ...stats,
      dailyRecords,
    };
  });
};

// ── Public API (same shape as before — server.ts needs zero changes) ──────────

export const getLeaderboardData = (enforcementStartDate?: string): UserStats[] => {
  const users = db.prepare('SELECT * FROM users').all();
  const records = db.prepare('SELECT * FROM daily_records').all();
  return rowsToUserStats(users, records, enforcementStartDate);
};

// Atomic transaction — the fix for the race condition
export const saveLeaderboardData = db.transaction((data: UserStats[]) => {
  for (const user of data) {
    stmtUpsertUser.run({
      userId: user.userId,
      name: user.name,
      avatarUrl: user.avatarUrl ?? '',
    });

    for (const [date, record] of Object.entries(user.dailyRecords)) {
      stmtUpsertRecord.run({
        userId: user.userId,
        date,
        distance: record.totalDistance,
        isCompleted: record.isCompleted ? 1 : 0,
        activities: JSON.stringify(record.activities ?? []),
      });
    }
  }
});

export type SyncMetaRecord = Record<string, string>;

export const getSyncMeta = (): SyncMetaRecord => {
  const rows = db.prepare('SELECT user_id, last_sync FROM sync_meta').all() as any[];
  return Object.fromEntries(rows.map(r => [r.user_id, r.last_sync]));
};

export const saveSyncMeta = (data: SyncMetaRecord) => {
  const upsertMany = db.transaction((entries: [string, string][]) => {
    for (const [userId, lastSync] of entries) {
      stmtUpsertSyncMeta.run({ userId, lastSync });
    }
  });
  upsertMany(Object.entries(data));
};

// ── Strava token storage ──────────────────────────────────────────────────────
// Raw persistence only: access_token/refresh_token come in already-encrypted
// (see services/stravaTokens.ts). This layer never sees plaintext secrets.

export interface StravaTokenRow {
  athlete_id: string;
  access_token: string;
  refresh_token: string;
  expires_at: number;
  scope: string | null;
  updated_at: number;
}

export const upsertStravaTokenRow = (row: {
  athleteId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scope: string | null;
}) => {
  stmtUpsertTokens.run(row);
};

export const getStravaTokenRow = (
  athleteId: string,
): StravaTokenRow | undefined =>
  stmtGetTokens.get(athleteId) as StravaTokenRow | undefined;

export const deleteStravaTokenRow = (athleteId: string) => {
  stmtDeleteTokens.run(athleteId);
};

// ── App config (key/value) ────────────────────────────────────────────────────

const stmtGetAllConfig = db.prepare("SELECT key, value FROM app_config");
const stmtSetConfig = db.prepare(`
  INSERT INTO app_config (key, value) VALUES (@key, @value)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value
`);

export const getAllConfigRows = (): Record<string, string> => {
  const rows = stmtGetAllConfig.all() as { key: string; value: string }[];
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
};

export const setConfigRow = (key: string, value: string) => {
  stmtSetConfig.run({ key, value });
};

// ── Day-row ops for the settlement engine (services/settlementStore.ts) ───────

const stmtListUserIds = db.prepare("SELECT user_id FROM users");
const stmtUserDayRows = db.prepare(
  "SELECT date, distance, is_completed, status, settled, admin_override FROM daily_records WHERE user_id = ?",
);
const stmtUserRow = db.prepare("SELECT * FROM users WHERE user_id = ?");
const stmtUserRecords = db.prepare(
  "SELECT * FROM daily_records WHERE user_id = ?",
);

// Updates distance only; never touches status/settled (caller gates writable days).
const stmtUpsertDayDistance = db.prepare(`
  INSERT INTO daily_records (user_id, date, distance, is_completed, activities, status, settled, admin_override)
  VALUES (@userId, @date, @distance, @isCompleted, @activities, 'open', 0, 0)
  ON CONFLICT(user_id, date) DO UPDATE SET
    distance     = excluded.distance,
    is_completed = excluded.is_completed,
    activities   = excluded.activities
`);

// Writes the settled outcome; leaves distance/activities as they are on conflict.
const stmtUpsertDaySettlement = db.prepare(`
  INSERT INTO daily_records (user_id, date, distance, is_completed, activities, status, settled, admin_override)
  VALUES (@userId, @date, 0, @isCompleted, '[]', @status, @settled, 0)
  ON CONFLICT(user_id, date) DO UPDATE SET
    status       = excluded.status,
    settled      = excluded.settled,
    is_completed = excluded.is_completed
`);

export interface DayRow {
  date: string;
  distance: number;
  is_completed: number;
  status: string | null;
  settled: number;
  admin_override: number;
}

export const listUserIds = (): string[] =>
  (stmtListUserIds.all() as { user_id: string }[]).map((r) => r.user_id);

export const getUserDayRows = (userId: string): DayRow[] =>
  stmtUserDayRows.all(userId) as DayRow[];

export const upsertUser = (u: {
  userId: string;
  name: string;
  avatarUrl: string;
}) => {
  stmtUpsertUser.run({ userId: u.userId, name: u.name, avatarUrl: u.avatarUrl ?? "" });
};

export const upsertDayDistance = (d: {
  userId: string;
  date: string;
  distance: number;
  isCompleted: number;
  activities: string;
}) => stmtUpsertDayDistance.run(d);

export const upsertDaySettlement = (d: {
  userId: string;
  date: string;
  status: string;
  settled: number;
  isCompleted: number;
}) => stmtUpsertDaySettlement.run(d);

// Admin day override: force a day's status and lock it from settlement.
const stmtSetOverride = db.prepare(`
  INSERT INTO daily_records (user_id, date, distance, is_completed, activities, status, settled, admin_override)
  VALUES (@userId, @date, 0, @isCompleted, '[]', @status, 1, 1)
  ON CONFLICT(user_id, date) DO UPDATE SET
    status         = excluded.status,
    is_completed   = excluded.is_completed,
    settled        = 1,
    admin_override = 1
`);
const stmtClearOverride = db.prepare(
  "UPDATE daily_records SET admin_override = 0, settled = 0 WHERE user_id = ? AND date = ?",
);

export const setDayOverride = (o: {
  userId: string;
  date: string;
  status: string;
}) =>
  stmtSetOverride.run({
    userId: o.userId,
    date: o.date,
    status: o.status,
    isCompleted: o.status === "completed" ? 1 : 0,
  });

// Unlocks a day so the settlement engine re-decides it on the next pass.
export const clearDayOverride = (userId: string, date: string) =>
  stmtClearOverride.run(userId, date);

export const getUserStats = (
  userId: string,
  enforcementStartDate?: string,
): UserStats | null => {
  const users = stmtUserRow.all(userId);
  if (!users.length) return null;
  const records = stmtUserRecords.all(userId);
  return rowsToUserStats(users, records, enforcementStartDate)[0] ?? null;
};

// ── Excel import/export (unchanged logic, just wired to SQLite now) ───────────

export const parseExcelFile = (
  buffer: Buffer,
  startDate: string = CHALLENGE_START_DATE,
): UserStats[] => {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const jsonData = XLSX.utils.sheet_to_json(sheet);

  return (jsonData as any[]).map((row, index) => {
    const userName = row['Name'] || `User ${index + 1}`;
    const userId = row['User ID'] ? String(row['User ID']) : `user-${index + 1}`;
    const dailyRecords: Record<string, DailyRecord> = {};

    let daysCompleted = 0, totalDistanceKm = 0, tempStreak = 0, maxStreak = 0;

    Object.keys(row).forEach(key => {
      if (!key.startsWith('Day ')) return;
      const dayNum = parseInt(key.replace('Day ', ''));
      const distance = parseFloat(row[key]);
      const dayDate = new Date(startDate);
      dayDate.setDate(dayDate.getDate() + (dayNum - 1));
      const dateStr = dayDate.toISOString().split('T')[0];
      const isCompleted = !isNaN(distance) && distance >= 1.0;

      if (isCompleted) { totalDistanceKm += distance; daysCompleted++; tempStreak++; }
      else { maxStreak = Math.max(maxStreak, tempStreak); tempStreak = 0; }

      dailyRecords[dateStr] = {
        date: dateStr,
        totalDistance: (distance || 0) * 1000,
        activities: [],
        isCompleted,
      };
    });

    maxStreak = Math.max(maxStreak, tempStreak);

    return {
      userId, name: userName,
      avatarUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(userName)}&background=random`,
      totalDistance: totalDistanceKm * 1000,
      completedDays: daysCompleted,
      currentStreak: tempStreak,
      longestStreak: maxStreak,
      missedDays: 100 - daysCompleted,
      sickDays: 0,
      sickPassesRemaining: MAX_SICK_PASSES,
      completionRate: (daysCompleted / 100) * 100,
      dailyRecords,
    };
  });
};

export const generateExcelTemplate = (
  data: UserStats[] = [],
  startDateStr: string = CHALLENGE_START_DATE,
): Buffer => {
  const headers = ['User ID', 'Name', ...Array.from({ length: 100 }, (_, i) => `Day ${i + 1}`)];
  const wsData = [headers];
  const startDate = new Date(startDateStr);

  (data.length ? data : [{ userId: 'user-example', name: 'Example User', dailyRecords: {} } as any]).forEach(user => {
    const row: any[] = [user.userId, user.name];
    for (let i = 1; i <= 100; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + (i - 1));
      const dateStr = d.toISOString().split('T')[0];
      const record = user.dailyRecords[dateStr];
      row.push(record ? record.totalDistance / 1000 : 0);
    }
    wsData.push(row);
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(wsData), 'Challenge Data');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};