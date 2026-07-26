import React from "react";
import { UserStats } from "../types";

interface Profile {
  id: string | number;
  firstname: string;
  lastname: string;
  profile: string;
}

interface Props {
  profile: Profile;
  stats: UserStats | null;
  rank: number | null;
  participants: number;
  onSync: () => void;
  syncing: boolean;
  isCooldownActive: boolean;
  cooldownLabel: string;
  syncDisabled: boolean;
  syncHelperText: string;
}

const localToday = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
};

const SyncButton: React.FC<
  Pick<
    Props,
    "onSync" | "syncing" | "isCooldownActive" | "cooldownLabel" | "syncDisabled"
  >
> = ({ onSync, syncing, isCooldownActive, cooldownLabel, syncDisabled }) => (
  <button
    onClick={onSync}
    disabled={syncDisabled}
    className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-all ${
      syncDisabled
        ? "cursor-not-allowed bg-inset text-ink-muted"
        : "bg-gradient-brand text-white shadow-sm hover:shadow-[0_8px_24px_-8px_var(--brand-glow)] hover:brightness-105 active:scale-95"
    }`}
  >
    {syncing ? (
      <>
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        Syncing…
      </>
    ) : isCooldownActive ? (
      <>
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 3" />
        </svg>
        Sync in {cooldownLabel}
      </>
    ) : (
      <>
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 2v6h-6M3 22v-6h6M21 8a9 9 0 0 0-15-3.7L3 8M3 16a9 9 0 0 0 15 3.7l3-3.7" />
        </svg>
        Sync my Strava
      </>
    )}
  </button>
);

export const PersonalHero: React.FC<Props> = ({
  profile,
  stats,
  rank,
  participants,
  onSync,
  syncing,
  isCooldownActive,
  cooldownLabel,
  syncDisabled,
  syncHelperText,
}) => {
  // Not yet on the leaderboard — first-time sync CTA.
  if (!stats) {
    return (
      <section className="flex flex-col items-start gap-4 rounded-3xl border border-brand-500/30 bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <img
            src={profile.profile}
            alt={profile.firstname}
            className="h-14 w-14 rounded-full object-cover ring-2 ring-brand-500/40"
          />
          <div>
            <h2 className="text-lg font-black text-ink">
              Welcome, {profile.firstname}! 👋
            </h2>
            <p className="text-sm text-ink-secondary">
              Sync your Strava to join the leaderboard and start your streak.
            </p>
          </div>
        </div>
        <SyncButton
          onSync={onSync}
          syncing={syncing}
          isCooldownActive={isCooldownActive}
          cooldownLabel={cooldownLabel}
          syncDisabled={syncDisabled}
        />
      </section>
    );
  }

  const today = localToday();
  const todayCompleted = !!stats.dailyRecords?.[today]?.isCompleted;
  const km = stats.totalDistance / 1000;
  const nextMilestone = Math.max(10, Math.ceil((km + 0.001) / 10) * 10);
  const toGo = Math.max(0, nextMilestone - km);
  const milestoneProgress = ((km % 10) / 10) * 100;

  return (
    <section className="relative overflow-hidden rounded-3xl border border-brand-500/30 bg-card p-6 sm:p-7">
      <div
        className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full opacity-50 blur-3xl"
        style={{
          background: "radial-gradient(circle, var(--brand-glow), transparent 70%)",
        }}
      />
      <div className="relative flex flex-col gap-6">
        {/* Header row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={profile.profile}
              alt={profile.firstname}
              className="h-14 w-14 rounded-full object-cover ring-2 ring-brand-500/40"
            />
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-500">
                My progress
              </div>
              <h2 className="text-xl font-black text-ink">
                Keep it up, {profile.firstname}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {rank != null && (
              <div className="rounded-2xl border border-hairline bg-inset px-4 py-2 text-center">
                <div className="text-2xl font-black leading-none text-ink">
                  #{rank}
                </div>
                <div className="mt-0.5 text-[11px] text-ink-muted">
                  of {participants}
                </div>
              </div>
            )}
            <div className="flex flex-col items-end gap-1">
              <SyncButton
                onSync={onSync}
                syncing={syncing}
                isCooldownActive={isCooldownActive}
                cooldownLabel={cooldownLabel}
                syncDisabled={syncDisabled}
              />
            </div>
          </div>
        </div>

        {/* Today status + stat chips */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div
            className={`col-span-2 flex items-center gap-3 rounded-2xl px-4 py-3 sm:col-span-1 ${
              todayCompleted
                ? "bg-good/10 text-good"
                : "bg-warn/10 text-warn"
            }`}
          >
            <span className="text-2xl">{todayCompleted ? "✅" : "🎯"}</span>
            <div>
              <div className="text-xs uppercase tracking-wide opacity-80">
                Today
              </div>
              <div className="font-bold">
                {todayCompleted ? "Done!" : "Not yet"}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-inset px-4 py-3">
            <div className="flex items-center gap-1 text-2xl font-black text-ink">
              {stats.currentStreak > 0 && (
                <span className="animate-flame text-xl">🔥</span>
              )}
              {stats.currentStreak}
            </div>
            <div className="text-[11px] text-ink-muted">Current streak</div>
          </div>

          <div className="rounded-2xl bg-inset px-4 py-3">
            <div className="text-2xl font-black text-ink">
              {stats.completedDays}
            </div>
            <div className="text-[11px] text-ink-muted">Days completed</div>
          </div>

          <div className="rounded-2xl bg-inset px-4 py-3">
            <div className="text-2xl font-black tabular-nums text-ink">
              {km.toFixed(1)}
            </div>
            <div className="text-[11px] text-ink-muted">Total km</div>
          </div>
        </div>

        {/* Next milestone meter */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <span className="font-semibold text-ink">
              Next milestone: {nextMilestone} km
            </span>
            <span className="tabular-nums text-ink-secondary">
              {toGo.toFixed(1)} km to go
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-brand-500/15">
            <div
              className="h-full rounded-full bg-gradient-brand transition-[width] duration-1000 ease-out"
              style={{ width: `${milestoneProgress}%` }}
            />
          </div>
        </div>

        {syncDisabled && (
          <p className="text-xs text-ink-muted">{syncHelperText}</p>
        )}
      </div>
    </section>
  );
};
