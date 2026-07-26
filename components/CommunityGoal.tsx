import React from "react";
import { AnimatedCounter } from "./AnimatedCounter";

interface Props {
  totalKm: number;
  totalCompletedDays: number;
  participants: number;
  possibleDays: number; // participants × days elapsed (max completable so far)
  dayDisplay: string;
}

export const CommunityGoal: React.FC<Props> = ({
  totalKm,
  totalCompletedDays,
  participants,
  possibleDays,
  dayDisplay,
}) => {
  const consistency =
    possibleDays > 0
      ? Math.min(100, (totalCompletedDays / possibleDays) * 100)
      : 0;

  return (
    <section className="relative overflow-hidden rounded-3xl border border-hairline bg-card p-6 sm:p-8">
      {/* ambient brand glow */}
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-60 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, var(--brand-glow), transparent 70%)",
        }}
      />

      <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
        {/* Hero: community distance */}
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-brand-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-brand-500">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
            {dayDisplay}
          </div>
          <div className="mt-4 flex items-end gap-2">
            <AnimatedCounter
              value={totalKm / 1000}
              decimals={0}
              className="text-6xl font-black leading-none tracking-tighter text-ink sm:text-7xl"
            />
            <span className="mb-1 text-2xl font-black text-ink-muted">km</span>
          </div>
          <p className="mt-2 text-sm text-ink-secondary">
            Distance covered together by the whole community
          </p>
        </div>

        {/* Consistency meter + sub-stats */}
        <div className="w-full max-w-md">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-sm font-semibold text-ink">
              Collective consistency
            </span>
            <span className="tabular-nums text-sm font-bold text-brand-500">
              {consistency.toFixed(0)}%
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-brand-500/15">
            <div
              className="h-full rounded-full bg-gradient-brand transition-[width] duration-1000 ease-out"
              style={{ width: `${consistency}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-ink-muted">
            {totalCompletedDays.toLocaleString()} of{" "}
            {possibleDays.toLocaleString()} possible days completed so far
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-inset px-4 py-3">
              <div className="text-2xl font-black text-ink">
                <AnimatedCounter value={participants} />
              </div>
              <div className="text-xs text-ink-muted">Participants</div>
            </div>
            <div className="rounded-xl bg-inset px-4 py-3">
              <div className="text-2xl font-black text-ink">
                <AnimatedCounter value={totalCompletedDays} />
              </div>
              <div className="text-xs text-ink-muted">Active days logged</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
