import React, { useState, useEffect } from "react";
import { UserStats } from "../types";
import { Link } from "react-router-dom";
import { formatDistance } from "../utils/dateUtils";
import {
  CHALLENGE_START_DATE,
  CHALLENGE_DURATION_DAYS,
  SYNC_COOLDOWN_MS,
} from "../constants";
import { getLoggedInUser, logout } from "../services/stravaAuth";
import { initialsAvatar } from "../utils/avatar";
import { CommunityGoal } from "../components/CommunityGoal";
import { PersonalHero } from "../components/PersonalHero";
import { Podium } from "../components/Podium";
import { LeaderboardSkeleton } from "../components/Skeleton";

interface SyncStatus {
  canSync: boolean;
  lastSyncedAt: string | null;
  nextAllowedAt: string | null;
  retryAfterMs: number;
  reason: string;
}

const getSyncStorageKey = (userId: string | number) => `sync_status_${userId}`;

const readStoredSyncStatus = (userId: string | number): SyncStatus | null => {
  try {
    const raw = localStorage.getItem(getSyncStorageKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as SyncStatus;
  } catch {
    return null;
  }
};

const persistSyncStatus = (
  userId: string | number,
  status: SyncStatus | null,
) => {
  if (!status) {
    localStorage.removeItem(getSyncStorageKey(userId));
    return;
  }
  localStorage.setItem(getSyncStorageKey(userId), JSON.stringify(status));
};

const formatCooldown = (remainingMs: number) => {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
};

// Current challenge day + how many days have elapsed (for the community meter).
const getChallengeInfo = (startDate: string = CHALLENGE_START_DATE) => {
  const start = new Date(startDate);
  const today = new Date();
  const startUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const diffDays = Math.floor((todayUtc - startUtc) / (1000 * 60 * 60 * 24));
  const dayNumber = diffDays + 1;
  const elapsedDays = Math.min(Math.max(diffDays + 1, 0), CHALLENGE_DURATION_DAYS);

  let display: string;
  if (diffDays < 0) {
    const daysUntil = Math.abs(diffDays);
    display = `Starts in ${daysUntil} day${daysUntil !== 1 ? "s" : ""}`;
  } else if (dayNumber > CHALLENGE_DURATION_DAYS) {
    display = `Challenge complete · ${CHALLENGE_DURATION_DAYS} days`;
  } else {
    display = `Day ${dayNumber} of ${CHALLENGE_DURATION_DAYS}`;
  }

  return { display, elapsedDays };
};

export const LeaderboardPage: React.FC = () => {
  const [stats, setStats] = useState<UserStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<"consistency" | "distance">(
    "consistency",
  );
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [now, setNow] = useState(Date.now());
  const [challengeStart, setChallengeStart] = useState<string>(
    CHALLENGE_START_DATE,
  );

  const syncStatusRef = React.useRef(syncStatus);
  syncStatusRef.current = syncStatus;

  const [loggedInUser] = useState(() => getLoggedInUser());

  useEffect(() => {
    if (!loggedInUser) {
      setSyncStatus(null);
      return;
    }

    const storedStatus = readStoredSyncStatus(loggedInUser.id);
    if (storedStatus) setSyncStatus(storedStatus);

    const loadSyncStatus = async () => {
      try {
        const response = await fetch(`/api/sync-status/${loggedInUser.id}`);
        if (!response.ok) throw new Error("Failed to fetch sync status");
        const data = await response.json();
        setSyncStatus(data);
        persistSyncStatus(loggedInUser.id, data);
      } catch (error) {
        console.error("Error loading sync status:", error);
      }
    };

    loadSyncStatus();
  }, []);

  useEffect(() => {
    if (!syncStatus?.nextAllowedAt) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [syncStatus?.nextAllowedAt]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const response = await fetch("/api/leaderboard");
        if (response.ok) {
          setStats(await response.json());
        } else {
          console.error("Failed to fetch leaderboard data");
        }
      } catch (error) {
        console.error("Error loading data:", error);
      } finally {
        setLoading(false);
      }
    };
    loadData();

    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => c?.challengeStartDate && setChallengeStart(c.challengeStartDate))
      .catch(() => {});
  }, []);

  const handleManualSync = async () => {
    if (!loggedInUser) return;

    setSyncing(true);
    try {
      // The server owns the sync now: it identifies the athlete from the
      // session cookie, fetches from Strava, and computes the stats. We send
      // no body — any client-submitted numbers would be ignored anyway.
      const response = await fetch("/api/sync", {
        method: "POST",
        credentials: "include",
      });

      if (response.ok) {
        const result = await response.json();
        const syncedAt = result.syncedAt ?? new Date().toISOString();
        const nextAllowedAt =
          result.nextAllowedAt ??
          new Date(Date.now() + SYNC_COOLDOWN_MS).toISOString();
        const nextStatus = {
          canSync: false,
          lastSyncedAt: syncedAt,
          nextAllowedAt,
          retryAfterMs: Math.max(0, new Date(nextAllowedAt).getTime() - Date.now()),
          reason:
            result.reason ??
            "You can sync once every 15 minutes to avoid duplicate updates and unnecessary Strava API requests.",
        };
        if (result.stats) {
          setStats((prevStats) => {
            const others = prevStats.filter(
              (s) => s.userId !== String(loggedInUser.id),
            );
            return [...others, result.stats];
          });
        }
        setSyncStatus(nextStatus);
        persistSyncStatus(loggedInUser.id, nextStatus);
      } else if (response.status === 429) {
        const data = await response.json();
        const nextStatus = {
          canSync: false,
          lastSyncedAt: data.lastSyncedAt ?? null,
          nextAllowedAt: data.nextAllowedAt ?? null,
          retryAfterMs: data.retryAfterMs ?? SYNC_COOLDOWN_MS,
          reason: data.reason,
        };
        setSyncStatus(nextStatus);
        persistSyncStatus(loggedInUser.id, nextStatus);
      } else if (response.status === 401) {
        alert("Your Strava connection has expired. Please reconnect.");
        logout();
      } else {
        console.error("Server sync failed");
        alert("Server sync failed. Please try again.");
      }
    } catch (error: any) {
      console.error("Sync failed", error);
      alert("Failed to sync activities. Please try again.");
    } finally {
      setSyncing(false);
    }
  };

  const remainingSyncMs = syncStatus?.nextAllowedAt
    ? Math.max(0, new Date(syncStatus.nextAllowedAt).getTime() - now)
    : 0;
  const isCooldownActive = !!loggedInUser && remainingSyncMs > 0;

  useEffect(() => {
    if (!loggedInUser || !syncStatusRef.current) return;
    if (remainingSyncMs === 0 && syncStatusRef.current.nextAllowedAt) {
      const cooledDownStatus = {
        ...syncStatusRef.current,
        canSync: true,
        retryAfterMs: 0,
      };
      setSyncStatus(cooledDownStatus);
      persistSyncStatus(loggedInUser.id, cooledDownStatus);
    }
  }, [remainingSyncMs === 0]);

  const syncDisabled = syncing || isCooldownActive;
  const syncHelperText = syncing
    ? "Fetching your latest activities from Strava…"
    : isCooldownActive
      ? `Sync available in ${formatCooldown(remainingSyncMs)}. ${syncStatus?.reason ?? "Please wait before syncing again."}`
      : syncStatus?.lastSyncedAt
        ? "You can sync again now. The 15-minute cooldown has finished."
        : "Sync pulls your latest Strava activities. A 15-minute cooldown prevents repeated duplicate requests.";

  const sortedStats = [...stats].sort((a, b) => {
    if (sortBy === "consistency") {
      if (b.completedDays !== a.completedDays)
        return b.completedDays - a.completedDays;
      return b.totalDistance - a.totalDistance;
    }
    return b.totalDistance - a.totalDistance;
  });

  const totalCommunityMeters = stats.reduce((acc, c) => acc + c.totalDistance, 0);
  const totalCompletedDays = stats.reduce((acc, c) => acc + c.completedDays, 0);
  const { display: dayDisplay, elapsedDays } = getChallengeInfo(challengeStart);
  const possibleDays = stats.length * Math.max(elapsedDays, 1);

  const myStats =
    loggedInUser != null
      ? stats.find((s) => String(s.userId) === String(loggedInUser.id)) ?? null
      : null;
  const myRankIndex = loggedInUser
    ? sortedStats.findIndex((s) => String(s.userId) === String(loggedInUser.id))
    : -1;
  const myRank = myRankIndex >= 0 ? myRankIndex + 1 : null;

  const podium = sortedStats.slice(0, 3);
  const rest = sortedStats.slice(3);

  if (loading) return <LeaderboardSkeleton />;

  return (
    <div className="space-y-8">
      {/* Community hero */}
      <div className="animate-slide-up">
        <CommunityGoal
          totalKm={totalCommunityMeters}
          totalCompletedDays={totalCompletedDays}
          participants={stats.length}
          possibleDays={possibleDays}
          dayDisplay={dayDisplay}
        />
      </div>

      {/* Personal progress */}
      {loggedInUser && (
        <div className="animate-slide-up" style={{ animationDelay: "60ms" }}>
          <PersonalHero
            profile={loggedInUser}
            stats={myStats}
            rank={myRank}
            participants={stats.length}
            onSync={handleManualSync}
            syncing={syncing}
            isCooldownActive={isCooldownActive}
            cooldownLabel={formatCooldown(remainingSyncMs)}
            syncDisabled={syncDisabled}
            syncHelperText={syncHelperText}
          />
        </div>
      )}

      {/* Sort toggle */}
      <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-ink">
            Leaderboard
          </h2>
          <p className="text-sm text-ink-secondary">
            Ranked by {sortBy === "consistency" ? "days completed" : "total distance"}
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-inset p-1">
          {(["consistency", "distance"] as const).map((key) => (
            <button
              key={key}
              onClick={() => setSortBy(key)}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold capitalize transition-all ${
                sortBy === key
                  ? "bg-card text-brand-500 shadow-sm"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      {stats.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-hairline bg-card p-12 text-center">
          <div className="text-4xl">🏃</div>
          <h3 className="mt-3 text-lg font-bold text-ink">No participants yet</h3>
          <p className="mt-1 text-sm text-ink-secondary">
            Connect Strava and be the first to log a day.
          </p>
        </div>
      ) : (
        <>
          {/* Podium */}
          {podium.length >= 3 && (
            <div className="pt-3">
              <Podium
                top={podium}
                sortBy={sortBy}
                loggedInUserId={loggedInUser?.id}
              />
            </div>
          )}

          {/* Full standings */}
          <div className="overflow-hidden rounded-2xl border border-hairline bg-card">
            <div className="hidden grid-cols-[3rem_1fr_7rem_7rem_6rem] items-center gap-4 border-b border-hairline px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted md:grid">
              <div>Rank</div>
              <div>Participant</div>
              <div className="text-center">Days</div>
              <div className="text-right">Distance</div>
              <div className="text-center">Streak</div>
            </div>

            <div className="divide-y divide-hairline">
              {(podium.length >= 3 ? rest : sortedStats).map((stat, i) => {
                const rank = (podium.length >= 3 ? 3 : 0) + i + 1;
                const isYou =
                  String(loggedInUser?.id) === String(stat.userId);
                return (
                  <Link
                    key={stat.userId}
                    to={`/user/${stat.userId}`}
                    className={`grid grid-cols-[2rem_1fr_auto] items-center gap-4 px-4 py-3.5 transition-colors hover:bg-inset md:grid-cols-[3rem_1fr_7rem_7rem_6rem] md:px-5 ${
                      isYou ? "bg-brand-500/[0.06]" : ""
                    }`}
                  >
                    <div className="text-center text-lg font-black text-ink-muted tabular-nums">
                      {rank}
                    </div>

                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={stat.avatarUrl}
                        alt={stat.name}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = initialsAvatar(stat.name);
                        }}
                        className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-hairline"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-bold text-ink">
                            {stat.name}
                          </span>
                          {isYou && (
                            <span className="shrink-0 rounded-full bg-brand-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-brand-500">
                              You
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-ink-muted">
                          {Math.round(stat.completionRate)}% consistency
                          <span className="md:hidden">
                            {" · "}
                            {stat.completedDays} days ·{" "}
                            {formatDistance(stat.totalDistance)} km
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="hidden text-center md:block">
                      <span className="inline-flex items-center rounded-full bg-good/10 px-2.5 py-0.5 text-sm font-bold text-good tabular-nums">
                        {stat.completedDays}
                      </span>
                    </div>

                    <div className="hidden text-right font-bold tabular-nums text-ink md:block">
                      {formatDistance(stat.totalDistance)}
                      <span className="ml-1 text-xs font-normal text-ink-muted">
                        km
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-1 md:justify-center">
                      {stat.currentStreak > 2 ? (
                        <span className="inline-flex items-center gap-1 font-black text-brand-500">
                          <span className="animate-flame">🔥</span>
                          {stat.currentStreak}
                        </span>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
