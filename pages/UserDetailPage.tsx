import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { StatCard } from "../components/StatCard";
import { AnimatedCounter } from "../components/AnimatedCounter";
import { ActivityCalendar } from "../components/ActivityCalendar";
import { DailyDistanceChart } from "../components/DailyDistanceChart";
import { ShareCard } from "../components/ShareCard";
import { Skeleton } from "../components/Skeleton";
import { CHALLENGE_START_DATE, CHALLENGE_DURATION_DAYS } from "../constants";
import { initialsAvatar } from "../utils/avatar";
import { UserStats } from "../types";

const dayDisplayForDetail = (startDate: string): string => {
  const start = new Date(startDate);
  const today = new Date();
  const startUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const diffDays = Math.floor((todayUtc - startUtc) / (1000 * 60 * 60 * 24));
  const dayNumber = diffDays + 1;
  if (diffDays < 0) return "Starts soon";
  if (dayNumber > CHALLENGE_DURATION_DAYS) return "Challenge complete";
  return `Day ${dayNumber} of ${CHALLENGE_DURATION_DAYS}`;
};

export const UserDetailPage: React.FC = () => {
  const { userId } = useParams<{ userId: string }>();
  const [stats, setStats] = useState<UserStats | null>(null);
  const [rank, setRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [challengeStart, setChallengeStart] = useState(CHALLENGE_START_DATE);

  useEffect(() => {
    const loadUserStats = async () => {
      if (!userId) return;
      try {
        const response = await fetch("/api/leaderboard");
        if (response.ok) {
          const allStats: UserStats[] = await response.json();
          const ranked = [...allStats].sort((a, b) => {
            if (b.completedDays !== a.completedDays)
              return b.completedDays - a.completedDays;
            return b.totalDistance - a.totalDistance;
          });
          const idx = ranked.findIndex((u) => u.userId === userId);
          if (idx >= 0) {
            setStats(ranked[idx]);
            setRank(idx + 1);
          } else {
            console.error("User not found");
          }
        }
      } catch (error) {
        console.error("Error loading user data:", error);
      } finally {
        setLoading(false);
      }
    };
    loadUserStats();

    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => c?.challengeStartDate && setChallengeStart(c.challengeStartDate))
      .catch(() => {});
  }, [userId]);

  if (loading) {
    return (
      <div className="space-y-8">
        <Skeleton className="h-24 w-64 rounded-2xl" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="py-20 text-center">
        <div className="text-4xl">🤔</div>
        <p className="mt-3 text-ink-secondary">User not found.</p>
        <Link to="/" className="mt-4 inline-block font-semibold text-brand-500">
          ← Back to leaderboard
        </Link>
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-6 sm:space-y-8">
      <Link
        to="/"
        className="inline-flex items-center gap-1 text-sm font-medium text-ink-secondary transition-colors hover:text-brand-500"
      >
        ← Back to leaderboard
      </Link>

      {/* Header */}
      <div className="flex items-center gap-4 sm:gap-5">
        <div className="relative shrink-0">
          <img
            src={stats.avatarUrl}
            alt={stats.name}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = initialsAvatar(stats.name);
            }}
            className="h-16 w-16 rounded-full object-cover ring-4 ring-hairline sm:h-20 sm:w-20"
          />
          {rank != null && rank <= 3 && (
            <span className="absolute -bottom-1 -right-1 text-2xl">
              {rank === 1 ? "🥇" : rank === 2 ? "🥈" : "🥉"}
            </span>
          )}
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-black tracking-tight text-ink sm:text-3xl">
            {stats.name}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            {rank != null && (
              <span className="rounded-full bg-inset px-2.5 py-0.5 font-semibold text-ink-secondary">
                Rank #{rank}
              </span>
            )}
            <span
              className={`rounded-full px-2.5 py-0.5 font-semibold ${
                stats.currentStreak > 0
                  ? "bg-brand-500/10 text-brand-500"
                  : "bg-inset text-ink-muted"
              }`}
            >
              {stats.currentStreak > 0
                ? `Active · ${stats.currentStreak}🔥`
                : "Resting"}
            </span>
          </div>
        </div>
      </div>

      {/* Stat tiles */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
        <StatCard
          tone="brand"
          label="Days completed"
          value={<AnimatedCounter value={stats.completedDays} />}
          subValue={`of ${CHALLENGE_DURATION_DAYS} days`}
        />
        <StatCard
          label="Total distance"
          value={
            <AnimatedCounter value={stats.totalDistance / 1000} decimals={1} suffix=" km" />
          }
          subValue="Run · walk · hike"
        />
        <StatCard
          label="Current streak"
          value={<AnimatedCounter value={stats.currentStreak} />}
          subValue={`Longest: ${stats.longestStreak} days`}
        />
        <StatCard
          tone="good"
          label="Consistency"
          value={<AnimatedCounter value={Math.round(stats.completionRate)} suffix="%" />}
          subValue="Completion rate"
        />
        <StatCard
          label="Days missed"
          value={<AnimatedCounter value={stats.missedDays} />}
          subValue={`${stats.sickPassesRemaining} sick ${
            stats.sickPassesRemaining === 1 ? "pass" : "passes"
          } left`}
        />
      </div>

      {/* Daily distance */}
      <div className="rounded-2xl border border-hairline bg-card p-4 sm:p-6">
        <DailyDistanceChart
          dailyRecords={stats.dailyRecords}
          challengeStart={challengeStart}
        />
      </div>

      {/* Heatmap */}
      <div className="rounded-2xl border border-hairline bg-card p-4 sm:p-6">
        <h3 className="mb-5 text-lg font-bold text-ink">Consistency heatmap</h3>
        <ActivityCalendar
          dailyRecords={stats.dailyRecords}
          challengeStart={challengeStart}
        />
      </div>

      {/* Share card */}
      <div className="rounded-2xl border border-hairline bg-card p-4 sm:p-6">
        <h3 className="mb-1 text-lg font-bold text-ink">Share your progress</h3>
        <p className="mb-5 text-sm text-ink-secondary">
          Download a card to post on your socials.
        </p>
        <ShareCard stats={stats} rank={rank} dayDisplay={dayDisplayForDetail(challengeStart)} />
      </div>
    </div>
  );
};
