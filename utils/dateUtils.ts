import {
  CHALLENGE_TZ_OFFSET_MIN,
  DAILY_DEADLINE_HOUR,
  CHALLENGE_START_DATE,
} from "../constants";

// ── IST anchoring (sick-pass rules) ──────────────────────────────────────────
// The challenge runs on one fixed clock (IST, UTC+5:30). A run's day = the IST
// calendar date of its UTC instant, so a run abroad is judged on the same clock
// as everyone else.
export const getIstDateString = (utcIso: string): string => {
  const ms = new Date(utcIso).getTime() + CHALLENGE_TZ_OFFSET_MIN * 60000;
  return new Date(ms).toISOString().slice(0, 10);
};

export const getIstToday = (): string =>
  getIstDateString(new Date().toISOString());

// Shift a YYYY-MM-DD string by whole days (UTC math → DST-safe).
export const addDaysToDate = (dateStr: string, delta: number): string => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
};

// Settlement cutoff for an IST day = 06:00 IST the *next* day, as a UTC epoch ms.
// (next day 06:00 IST = next day 00:30 UTC = day 00:00 UTC + 24h30m)
export const dayCutoffUtcMs = (istDate: string): number => {
  const [y, m, d] = istDate.split("-").map(Number);
  const minutes = 24 * 60 + DAILY_DEADLINE_HOUR * 60 - CHALLENGE_TZ_OFFSET_MIN;
  return Date.UTC(y, m - 1, d) + minutes * 60000;
};

// 1-based challenge day number for an IST date (Day 1 = CHALLENGE_START_DATE).
export const challengeDayNumber = (
  istDate: string,
  startDate: string = CHALLENGE_START_DATE,
): number => {
  const [y1, m1, d1] = istDate.split("-").map(Number);
  const [y0, m0, d0] = startDate.split("-").map(Number);
  const diff =
    (Date.UTC(y1, m1 - 1, d1) - Date.UTC(y0, m0 - 1, d0)) / 86400000;
  return diff + 1;
};

// Replaced date-fns with native implementation
export const getLocalDateString = (isoDateString: string): string => {
  // Take the first 10 chars (YYYY-MM-DD) from the ISO string provided by Strava's start_date_local
  // This avoids any browser timezone conversion issues.
  return isoDateString.substring(0, 10);
};

export const generateChallengeDates = (startDate: string, duration: number): string[] => {
  const dates: string[] = [];
  const [y, m, d] = startDate.split('-').map(Number);
  // Create date at noon to avoid timezone/DST edge cases shifting the day
  const cursor = new Date(y, m - 1, d, 12, 0, 0); 

  for (let i = 0; i < duration; i++) {
    const current = new Date(cursor);
    current.setDate(cursor.getDate() + i);
    
    // Format to YYYY-MM-DD
    const year = current.getFullYear();
    const month = String(current.getMonth() + 1).padStart(2, '0');
    const day = String(current.getDate()).padStart(2, '0');
    dates.push(`${year}-${month}-${day}`);
  }
  return dates;
};

export const formatDistance = (meters: number): string => {
  return (meters / 1000).toFixed(2);
};