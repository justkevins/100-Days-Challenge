// services/settlement.ts
// Pure settlement engine. Given a user's per-day inputs (distance + current
// frozen state), decides each day's final status chronologically, spending the
// shared sick-pass budget in date order. No DB here — Step C wires persistence.
//
// Zones (see plan):
//  - Backfill (date < enforcementStartDate): settle from Strava truth, no
//    auto-sick. Admin reconciles gaps (via adminOverride).
//  - Live (date >= enforcementStartDate): at the day's 06:00-IST cutoff,
//    >=1km logged in time -> completed; else a pass -> sick (if budget left);
//    else missed. Before the cutoff the day stays open.
import { DayStatus } from "../types";
import { dayCutoffUtcMs } from "../utils/dateUtils";

export interface DaySettleInput {
  date: string; // YYYY-MM-DD (IST)
  distance: number; // meters logged so far
  status: DayStatus; // current stored status ('open' if never settled)
  settled: boolean; // already frozen?
  adminOverride: boolean; // locked by an admin?
}

export interface DaySettleResult {
  date: string;
  status: DayStatus;
  settled: boolean;
  changed: boolean; // status/settled differs from input → needs a DB write
}

export interface SettleOpts {
  enforcementStartDate: string;
  nowMs: number;
  minDistance: number;
  maxSickPasses: number;
}

export const settleDays = (
  days: DaySettleInput[],
  opts: SettleOpts,
): DaySettleResult[] => {
  const sorted = [...days].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  let sickUsed = 0; // counts every 'sick' day (admin + auto) toward the budget
  const out: DaySettleResult[] = [];

  for (const d of sorted) {
    let status: DayStatus;
    let settled: boolean;

    if (d.adminOverride) {
      status = d.status; // admin-locked, untouched
      settled = true;
    } else if (d.settled) {
      status = d.status; // already frozen, stays frozen
      settled = true;
    } else if (d.date < opts.enforcementStartDate) {
      // Backfill / onboarding zone: this is the import window, so days are NEVER
      // frozen — they stay writable and re-derive their status from the latest
      // Strava truth on every sync. Freezing here (settled=true) would reject a
      // run logged or fetched after the first settle, which is the "missing run"
      // bug. No auto-sick; streak/sick are gated off pre-enforcement anyway.
      status = d.distance >= opts.minDistance ? "completed" : "missed";
      settled = false;
    } else if (opts.nowMs >= dayCutoffUtcMs(d.date)) {
      // Live zone, past cutoff → freeze.
      if (d.distance >= opts.minDistance) status = "completed";
      else if (sickUsed < opts.maxSickPasses) status = "sick";
      else status = "missed";
      settled = true;
    } else {
      // Live zone, still open (today / before cutoff).
      status = "open";
      settled = false;
    }

    if (status === "sick") sickUsed++;

    out.push({
      date: d.date,
      status,
      settled,
      changed: status !== d.status || settled !== d.settled,
    });
  }

  return out;
};
