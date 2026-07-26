export const CHALLENGE_START_DATE = "2026-02-04";
export const CHALLENGE_DURATION_DAYS = 100;
export const MIN_DISTANCE_METERS = 1000; // 1km requirement
export const ALLOWED_TYPES = ["Run", "Walk", "Hike"];
export const SYNC_COOLDOWN_MS = 15 * 60 * 1000;

// Sick-pass challenge rules ────────────────────────────────────────────────
// Live rules (06:00-IST deadline, auto-sick, no backlog) begin on this date.
// Days before it are backfilled from Strava truth (admin reconciles gaps).
// TODO: set to the announced go-live date (this week).
export const ENFORCEMENT_START_DATE = "2026-02-04";
export const CHALLENGE_TZ_OFFSET_MIN = 330; // IST = UTC+5:30, fixed (no DST)
export const DAILY_DEADLINE_HOUR = 6; // 06:00 IST next-day cutoff
export const MAX_SICK_PASSES = 3;


export const STRAVA_CLIENT_ID = "202848";
