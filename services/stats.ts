// services/stats.ts
// Single source of truth for deriving challenge stats from a day→record map.
// Both the activity path (services/processor.ts) and the DB read path
// (rowsToUserStats in services/dataManager.ts) feed their dailyRecords through
// here so the streak/completion math can't drift.
//
// Status-based (sick-pass rules): a day's outcome is its settled `status`.
//  - `completed` or `sick` continue a streak; `missed` breaks it.
//  - today still `open` (or absent, pre-first-sync) = grace, doesn't break.
//  - "today" is the IST calendar date (the challenge's single clock).
// Records without a `status` (pre-settlement / activity path) fall back to
// isCompleted, preserving the old behaviour (completed vs missed, today grace).
import { DailyRecord, DayStatus } from "../types";
import { MAX_SICK_PASSES } from "../constants";
import { getIstToday } from "../utils/dateUtils";

export interface ComputedStats {
  totalDistance: number;
  completedDays: number;
  missedDays: number;
  sickDays: number;
  sickPassesRemaining: number;
  currentStreak: number;
  longestStreak: number;
  completionRate: number;
}

const shiftDay = (dateStr: string, delta: number): string => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
};
const prevDay = (dateStr: string): string => shiftDay(dateStr, -1);
const nextDay = (dateStr: string): string => shiftDay(dateStr, 1);

// 'absent' = no record for that day. Everything else is a DayStatus.
type EffStatus = DayStatus | "absent";

const keeps = (s: EffStatus): boolean => s === "completed" || s === "sick";

export const computeStats = (
  dailyRecords: Record<string, DailyRecord>,
  today: string = getIstToday(),
  enforcementStartDate?: string,
): ComputedStats => {
  // A day only feeds the streak / sick-pass rules once the *live* challenge has
  // started (date >= enforcementStartDate). Days before it are display-only:
  // their distance still shows, but they neither build nor break a streak and
  // never spend a sick pass. If no enforcement date is given, every day is live
  // (preserves the old behaviour for callers that don't pass one).
  const isLive = (date: string): boolean =>
    !enforcementStartDate || date >= enforcementStartDate;

  const statusOf = (date: string): EffStatus => {
    const r = dailyRecords[date];
    if (!r) return "absent";
    // Settled outcomes are authoritative. 'open' (or no status) is provisional:
    // a day with >=1km already logged counts now, even before its cutoff.
    if (r.status && r.status !== "open") return r.status;
    if (r.isCompleted) return "completed";
    return date === today ? "open" : "missed";
  };

  const dates = Object.keys(dailyRecords)
    .filter((d) => d <= today)
    .sort();

  // Totals / counts over days that have a record, up to today.
  let totalDistance = 0;
  let completedDays = 0;
  let missedDays = 0;
  let sickDays = 0;
  for (const date of dates) {
    totalDistance += dailyRecords[date].totalDistance;
    const s = statusOf(date);
    if (s === "completed") completedDays++;
    else if (s === "sick" && isLive(date)) sickDays++;
    else if (s === "missed") missedDays++;
  }

  // Longest streak: calendar walk from the first record to today.
  let longestStreak = 0;
  if (dates.length > 0) {
    let temp = 0;
    for (let cursor = dates[0]; cursor <= today; cursor = nextDay(cursor)) {
      // Pre-enforcement days reset the run, so the streak starts fresh on the
      // enforcement date rather than inheriting backfill history.
      if (isLive(cursor) && keeps(statusOf(cursor))) {
        temp++;
        longestStreak = Math.max(longestStreak, temp);
      } else {
        temp = 0;
      }
    }
  }

  // Current streak: backwards from today. Today not-yet-kept = grace. The walk
  // stops at the enforcement boundary, so before it every streak reads 0.
  let currentStreak = 0;
  if (isLive(today) && keeps(statusOf(today))) currentStreak++;
  for (
    let cursor = prevDay(today);
    isLive(cursor) && keeps(statusOf(cursor));
    cursor = prevDay(cursor)
  ) {
    currentStreak++;
  }

  const completionRate =
    dates.length > 0 ? (completedDays / dates.length) * 100 : 0;

  return {
    totalDistance,
    completedDays,
    missedDays,
    sickDays,
    sickPassesRemaining: Math.max(0, MAX_SICK_PASSES - sickDays),
    currentStreak,
    longestStreak,
    completionRate,
  };
};
