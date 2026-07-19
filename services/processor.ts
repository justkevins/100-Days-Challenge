import { StravaActivity, DailyRecord, UserStats } from '../types';
import { getLocalDateString, generateChallengeDates } from '../utils/dateUtils';
import { CHALLENGE_START_DATE, CHALLENGE_DURATION_DAYS, MIN_DISTANCE_METERS, ALLOWED_TYPES } from '../constants';
import { computeStats } from './stats';

// Normalize raw Strava activities into per-day DailyRecords, then derive the
// UserStats summary. Day bucketing and the 1km rule live here; the streak /
// completion math is delegated to services/stats.ts (shared with the DB read
// path) so the two can't drift.
export const processUserActivities = (
  userId: string,
  userName: string,
  userAvatar: string,
  rawActivities: StravaActivity[]
): UserStats => {

  const challengeDates = generateChallengeDates(CHALLENGE_START_DATE, CHALLENGE_DURATION_DAYS);
  const dailyMap: Record<string, DailyRecord> = {};

  // Create a date object for "tomorrow" to filter future challenge dates
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0); // Start of tomorrow

  // Initialize all challenge days as empty
  challengeDates.forEach(date => {
    // Optimization: Don't process future dates beyond today
    // Parse date string (YYYY-MM-DD)
    const [y, m, d] = date.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);

    if (dateObj < tomorrow) {
        dailyMap[date] = {
            date,
            totalDistance: 0,
            activities: [],
            isCompleted: false
        };
    }
  });

  // Aggregate Strava Activities
  rawActivities.forEach(act => {
    // Filter by allowed types
    if (!ALLOWED_TYPES.includes(act.type)) return;

    const dateKey = getLocalDateString(act.start_date_local);

    // Only count if within challenge range and already initialized
    if (dailyMap[dateKey]) {
      dailyMap[dateKey].activities.push(act);
      dailyMap[dateKey].totalDistance += act.distance;
    }
  });

  // Calculate Status (The 1km Rule)
  Object.values(dailyMap).forEach(record => {
    record.isCompleted = record.totalDistance >= MIN_DISTANCE_METERS;
  });

  // Derive streaks / completion via the shared calculator.
  const stats = computeStats(dailyMap);

  return {
    userId,
    name: userName,
    avatarUrl: userAvatar,
    ...stats,
    dailyRecords: dailyMap,
  };
};
