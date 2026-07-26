// services/settlementStore.ts
// DB orchestration for the settlement engine: turns stored day rows + freshly
// synced distances into frozen daily outcomes. Kept separate from dataManager
// (which owns the raw SQL) and settlement.ts (pure logic) to avoid a cycle.
import {
  getUserDayRows,
  listUserIds,
  upsertDayDistance,
  upsertDaySettlement,
  DayRow,
} from "./dataManager";
import { settleDays, DaySettleInput } from "./settlement";
import { getChallengeConfig, ChallengeConfig } from "./config";
import { DayBucket } from "./processor";
import { DayStatus } from "../types";
import {
  dayCutoffUtcMs,
  getIstDateString,
  addDaysToDate,
} from "../utils/dateUtils";
import { MIN_DISTANCE_METERS, MAX_SICK_PASSES, CHALLENGE_DURATION_DAYS } from "../constants";

// Every challenge day from the start up to today (IST), capped at the 100-day
// window. Future days aren't settled.
const challengeRange = (cfg: ChallengeConfig, nowMs: number): string[] => {
  const start = cfg.challengeStartDate;
  const lastDay = addDaysToDate(start, CHALLENGE_DURATION_DAYS - 1);
  const today = getIstDateString(new Date(nowMs).toISOString());
  const end = today < lastDay ? today : lastDay;
  if (end < start) return [];
  const out: string[] = [];
  for (let c = start; c <= end; c = addDaysToDate(c, 1)) out.push(c);
  return out;
};

const rowMap = (rows: DayRow[]): Record<string, DayRow> =>
  Object.fromEntries(rows.map((r) => [r.date, r]));

// Write freshly-synced distances into days that still accept them: backfill-zone
// days (genesis import) or live days before their cutoff. Frozen (settled) and
// admin-overridden days are left untouched — this is the "no backlog" guard.
export const writeDayDistances = (
  userId: string,
  dayData: Record<string, DayBucket>,
  cfg: ChallengeConfig,
  nowMs: number,
): void => {
  const existing = rowMap(getUserDayRows(userId));

  for (const date of challengeRange(cfg, nowMs)) {
    const row = existing[date];
    if (row && (row.settled === 1 || row.admin_override === 1)) continue;

    const writable =
      date < cfg.enforcementStartDate || nowMs < dayCutoffUtcMs(date);
    if (!writable) continue; // live day past cutoff → no backfilling it

    const bucket = dayData[date];
    if (!bucket && !row) continue; // no run and no existing row → nothing to do

    const distance = bucket ? bucket.distance : 0;
    upsertDayDistance({
      userId,
      date,
      distance,
      isCompleted: distance >= MIN_DISTANCE_METERS ? 1 : 0,
      activities: JSON.stringify(bucket ? bucket.activities : []),
    });
  }
};

// Freeze every day whose time has come, writing back only the ones that changed.
export const settleUser = (
  userId: string,
  cfg: ChallengeConfig,
  nowMs: number,
): void => {
  const existing = rowMap(getUserDayRows(userId));

  const inputs: DaySettleInput[] = challengeRange(cfg, nowMs).map((date) => {
    const r = existing[date];
    return {
      date,
      distance: r ? r.distance : 0,
      status: (r?.status as DayStatus) || "open",
      settled: r ? r.settled === 1 : false,
      adminOverride: r ? r.admin_override === 1 : false,
    };
  });

  const results = settleDays(inputs, {
    enforcementStartDate: cfg.enforcementStartDate,
    nowMs,
    minDistance: MIN_DISTANCE_METERS,
    maxSickPasses: MAX_SICK_PASSES,
  });

  for (const res of results) {
    if (!res.changed) continue;
    upsertDaySettlement({
      userId,
      date: res.date,
      status: res.status,
      settled: res.settled ? 1 : 0,
      isCompleted: res.status === "completed" ? 1 : 0,
    });
  }
};

export const settleAllUsers = (nowMs: number = Date.now()): void => {
  const cfg = getChallengeConfig();
  for (const id of listUserIds()) settleUser(id, cfg, nowMs);
};
