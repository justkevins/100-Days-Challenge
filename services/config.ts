// services/config.ts
// Admin-editable challenge config (dates), backed by the app_config table with
// constants.ts as defaults. Cached in-process; cache clears on write.
import { CHALLENGE_START_DATE, ENFORCEMENT_START_DATE } from "../constants";
import { getAllConfigRows, setConfigRow } from "./dataManager";

export interface ChallengeConfig {
  challengeStartDate: string;
  enforcementStartDate: string;
}

const KEY = {
  challengeStartDate: "challenge_start_date",
  enforcementStartDate: "enforcement_start_date",
} as const;

const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

let cache: ChallengeConfig | null = null;

export const getChallengeConfig = (): ChallengeConfig => {
  if (cache) return cache;
  const rows = getAllConfigRows();
  cache = {
    challengeStartDate: rows[KEY.challengeStartDate] || CHALLENGE_START_DATE,
    enforcementStartDate:
      rows[KEY.enforcementStartDate] || ENFORCEMENT_START_DATE,
  };
  return cache;
};

// Applies a partial update after validation. Enforcement must be on/after the
// challenge start. Returns the resulting config.
export const setChallengeConfig = (
  patch: Partial<ChallengeConfig>,
): ChallengeConfig => {
  const current = getChallengeConfig();
  const next: ChallengeConfig = {
    challengeStartDate: patch.challengeStartDate ?? current.challengeStartDate,
    enforcementStartDate:
      patch.enforcementStartDate ?? current.enforcementStartDate,
  };

  if (!isDate(next.challengeStartDate) || !isDate(next.enforcementStartDate)) {
    throw new Error("Dates must be in YYYY-MM-DD format");
  }
  if (next.enforcementStartDate < next.challengeStartDate) {
    throw new Error("enforcementStartDate must be on/after challengeStartDate");
  }

  if (patch.challengeStartDate !== undefined) {
    setConfigRow(KEY.challengeStartDate, next.challengeStartDate);
  }
  if (patch.enforcementStartDate !== undefined) {
    setConfigRow(KEY.enforcementStartDate, next.enforcementStartDate);
  }

  cache = null; // invalidate
  return getChallengeConfig();
};
