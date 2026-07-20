import React from "react";
import {
  MIN_DISTANCE_METERS,
  CHALLENGE_DURATION_DAYS,
  MAX_SICK_PASSES,
  DAILY_DEADLINE_HOUR,
} from "../constants";

const KM = MIN_DISTANCE_METERS / 1000;
const DEADLINE = `${DAILY_DEADLINE_HOUR}:00 AM IST`;

const rules = [
  {
    icon: "🏃",
    title: `Move ${KM} km every day`,
    body: "Run, walk, or hike at least the daily minimum. Several short activities in one day all add up toward your total.",
  },
  {
    icon: "⏰",
    title: `Log before ${DEADLINE}`,
    body: `Record on Strava, then hit Sync before ${DEADLINE} the next morning. No backlogs or bulk updates — once the deadline passes, the day is locked.`,
  },
  {
    icon: "🎟️",
    title: `${MAX_SICK_PASSES} sick passes`,
    body: `Can't run, or forget to log in time? A miss uses one of your ${MAX_SICK_PASSES} sick passes and keeps your streak alive. They're limited — spend them wisely.`,
  },
  {
    icon: "🔥",
    title: "Keep the streak",
    body: "Your streak counts consecutive completed days — and sick-pass days keep it going. Run out of passes and miss a day, the streak resets, but you stay on the board.",
  },
];

export const AboutPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-3xl animate-fade-in space-y-10">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-hairline bg-card p-8 sm:p-10">
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full opacity-60 blur-3xl"
          style={{ background: "radial-gradient(circle, var(--brand-glow), transparent 70%)" }}
        />
        <div className="relative">
          <div className="inline-flex items-center gap-2 rounded-full bg-brand-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-brand-500">
            {CHALLENGE_DURATION_DAYS}-day challenge
          </div>
          <h1 className="mt-4 text-4xl font-black tracking-tight text-ink">
            Build the habit,{" "}
            <span className="text-gradient-brand">one day at a time</span>
          </h1>
          <p className="mt-3 text-lg text-ink-secondary">
            A community challenge to keep you moving every single day for{" "}
            {CHALLENGE_DURATION_DAYS} days. Log {KM} km a day before{" "}
            {DEADLINE} — with {MAX_SICK_PASSES} sick passes for the days life gets
            in the way.
          </p>
        </div>
      </div>

      {/* Rules */}
      <div>
        <h2 className="mb-4 text-2xl font-black tracking-tight text-ink">
          The rules
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {rules.map((rule, i) => (
            <div
              key={i}
              className="rounded-2xl border border-hairline bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-brand-400/40"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-500/10 text-2xl">
                {rule.icon}
              </div>
              <h3 className="mt-3 font-bold text-ink">{rule.title}</h3>
              <p className="mt-1 text-sm text-ink-secondary">{rule.body}</p>
            </div>
          ))}
        </div>
      </div>

      {/* How it works */}
      <div className="rounded-2xl border border-hairline bg-card p-6 sm:p-8">
        <h2 className="mb-3 text-xl font-black tracking-tight text-ink">
          How it works
        </h2>
        <p className="text-ink-secondary">
          The app connects to Strava to read your activities and buckets each run
          by its IST calendar day, so the challenge runs on one clock for everyone
          — even runs logged while travelling. Each day settles at {DEADLINE} the
          next morning: log {KM} km in time and you're marked complete; miss it
          and a sick pass covers you, until you run out.
        </p>
        <div className="mt-5 flex gap-3 rounded-xl bg-inset p-4">
          <span className="text-xl">💬</span>
          <p className="text-sm text-ink-secondary">
            <span className="font-semibold text-ink">Share your day:</span> your
            detail page generates a{" "}
            <code className="rounded bg-card px-1.5 py-0.5 font-mono text-xs text-ink">
              #HDOR
            </code>{" "}
            caption (day number · today's km · total km) to copy straight into the
            group chat.
          </p>
        </div>
        <div className="mt-3 flex gap-3 rounded-xl bg-inset p-4">
          <span className="text-xl">🔒</span>
          <p className="text-sm text-ink-secondary">
            <span className="font-semibold text-ink">Privacy:</span> we only read
            your activity type, distance, and date. No heart rate, no location
            maps, no private notes.
          </p>
        </div>
      </div>
    </div>
  );
};
