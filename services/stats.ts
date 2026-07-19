// services/stats.ts
// Single source of truth for deriving challenge stats from a day→record map.
// Both the activity path (services/processor.ts) and the DB read path
// (rowsToUserStats in services/dataManager.ts) feed their dailyRecords through
// here so the streak/completion math can't drift between client and server.
//
// Domain rules preserved (see CLAUDE.md):
//  - completion is per stored day's isCompleted flag (the 1km rule is applied
//    upstream when records are built);
//  - "today" is the UTC calendar date, matching the prior behaviour of both
//    implementations (new Date().toISOString() sliced to YYYY-MM-DD);
//  - current streak counts consecutive completed days backwards from today;
//    if today isn't done yet (missing or incomplete) it starts from yesterday
//    instead of zeroing out.
import { DailyRecord } from "../types";

export interface ComputedStats {
  totalDistance: number;
  completedDays: number;
  missedDays: number;
  currentStreak: number;
  longestStreak: number;
  completionRate: number;
}

// UTC calendar date, YYYY-MM-DD. Kept deliberately UTC-based to match the
// existing streak behaviour; do not swap for a locale-dependent "today".
export const getUtcToday = (): string => new Date().toISOString().slice(0, 10);

// +/- one calendar day for a YYYY-MM-DD string, computed in UTC so it never
// drifts across DST. Streaks walk day-by-day, so a missing day (a gap) counts
// as not-completed and correctly breaks the run.
const shiftDay = (dateStr: string, delta: number): string => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
};
const prevDay = (dateStr: string): string => shiftDay(dateStr, -1);
const nextDay = (dateStr: string): string => shiftDay(dateStr, 1);

export const computeStats = (
  dailyRecords: Record<string, DailyRecord>,
  today: string = getUtcToday(),
): ComputedStats => {
  // Only days up to and including today count toward totals/rates.
  const dates = Object.keys(dailyRecords)
    .filter((d) => d <= today)
    .sort();

  // Totals / completion counts are over the days that actually have a record.
  let totalDistance = 0;
  let completedDays = 0;
  let missedDays = 0;
  for (const date of dates) {
    const rec = dailyRecords[date];
    totalDistance += rec.totalDistance;
    if (rec.isCompleted) completedDays++;
    else missedDays++;
  }

  // Longest streak: walk the calendar from the first record up to today so a
  // missing day breaks the run, same rule the current streak uses below.
  let longestStreak = 0;
  if (dates.length > 0) {
    let temp = 0;
    for (let cursor = dates[0]; cursor <= today; cursor = nextDay(cursor)) {
      if (dailyRecords[cursor]?.isCompleted) {
        temp++;
        longestStreak = Math.max(longestStreak, temp);
      } else {
        temp = 0;
      }
    }
  }

  // Current streak: walk backwards from today. Today's own record not being
  // completed (or not existing yet, e.g. before the day's first sync) is a
  // grace case — start from yesterday rather than resetting to zero.
  let currentStreak = 0;
  let cursor = today;
  const todayRec = dailyRecords[today];
  if (todayRec && todayRec.isCompleted) {
    currentStreak++;
  }
  cursor = prevDay(cursor);
  while (dailyRecords[cursor]?.isCompleted) {
    currentStreak++;
    cursor = prevDay(cursor);
  }

  const completionRate =
    dates.length > 0 ? (completedDays / dates.length) * 100 : 0;

  return {
    totalDistance,
    completedDays,
    missedDays,
    currentStreak,
    longestStreak,
    completionRate,
  };
};
