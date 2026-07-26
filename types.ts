export enum ActivityType {
  Run = 'Run',
  Walk = 'Walk',
  Hike = 'Hike', // Often grouped with Walk in challenges
  Other = 'Other'
}

export interface StravaActivity {
  id: string;
  name: string;
  distance: number; // in meters
  type: ActivityType;
  start_date: string; // UTC ISO — used to anchor the day to IST
  start_date_local: string; // ISO String "2023-10-27T08:00:00Z"
  moving_time: number; // seconds
}

// Settled outcome of a challenge day. `open` = not yet frozen (today / pre-cutoff).
export type DayStatus = "open" | "completed" | "sick" | "missed";

export interface DailyRecord {
  date: string; // YYYY-MM-DD (IST calendar day)
  totalDistance: number; // meters
  activities: StravaActivity[];
  isCompleted: boolean; // >= 1km
  status?: DayStatus; // populated by the settlement engine (Step B)
}

export interface UserStats {
  userId: string;
  name: string;
  avatarUrl: string;
  totalDistance: number; // meters
  completedDays: number; // count
  currentStreak: number;
  longestStreak: number;
  missedDays: number;
  sickDays: number; // sick-pass days used
  sickPassesRemaining: number; // of MAX_SICK_PASSES
  completionRate: number; // percentage
  dailyRecords: Record<string, DailyRecord>; // Map date -> record
}

export interface User {
  id: string;
  firstname: string;
  lastname: string;
  profile: string;
}

// OAuth Types
export interface StravaTokenResponse {
  token_type: string;
  expires_at: number;
  expires_in: number;
  refresh_token: string;
  access_token: string;
  athlete: {
    id: number;
    username: string;
    firstname: string;
    lastname: string;
    profile: string; // URL to avatar
  };
}
