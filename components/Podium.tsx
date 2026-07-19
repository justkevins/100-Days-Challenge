import React from "react";
import { Link } from "react-router-dom";
import { m } from "motion/react";
import { UserStats } from "../types";
import { formatDistance } from "../utils/dateUtils";

interface Props {
  top: UserStats[]; // up to 3, already in rank order (index 0 = 1st)
  sortBy: "consistency" | "distance";
  loggedInUserId?: string | number | null;
}

const RANK = [
  {
    medal: "🥇",
    ring: "ring-[#f5b301]",
    ped: "bg-gradient-brand",
    pedH: "h-24 sm:h-32",
    num: "text-white/90",
    avatar: "h-16 w-16 sm:h-24 sm:w-24",
    glow: true,
    crown: true,
  },
  {
    medal: "🥈",
    ring: "ring-[#9aa4b2]",
    ped: "bg-elevated border-x border-t border-hairline",
    pedH: "h-16 sm:h-24",
    num: "text-ink-muted",
    avatar: "h-12 w-12 sm:h-20 sm:w-20",
    glow: false,
    crown: false,
  },
  {
    medal: "🥉",
    ring: "ring-[#c2703f]",
    ped: "bg-elevated border-x border-t border-hairline",
    pedH: "h-12 sm:h-16",
    num: "text-ink-muted",
    avatar: "h-12 w-12 sm:h-20 sm:w-20",
    glow: false,
    crown: false,
  },
];

// Left-to-right visual order: 2nd, 1st, 3rd (indexes into `top`)
const ORDER = [1, 0, 2];

export const Podium: React.FC<Props> = ({ top, sortBy, loggedInUserId }) => {
  if (top.length < 3) return null;

  return (
    <div className="relative">
      {/* champion spotlight */}
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-40 w-40 -translate-x-1/2 rounded-full opacity-70 blur-3xl"
        style={{ background: "radial-gradient(circle, var(--brand-glow), transparent 70%)" }}
      />
      <div className="relative mx-auto flex max-w-2xl items-end justify-center gap-2 sm:gap-4">
        {ORDER.map((topIdx, pos) => {
          const user = top[topIdx];
          const meta = RANK[topIdx];
          const rank = topIdx + 1;
          const isYou = String(loggedInUserId) === String(user.userId);
          const primary =
            sortBy === "distance"
              ? `${formatDistance(user.totalDistance)} km`
              : `${user.completedDays} days`;
          const secondary =
            sortBy === "distance"
              ? `${user.completedDays} days`
              : `${formatDistance(user.totalDistance)} km`;

          // 3rd rises first, champion last for drama
          const colDelay = pos * 0.08;
          const pedDelay = (3 - rank) * 0.12 + 0.15;

          return (
            <m.div
              key={user.userId}
              className="flex flex-1 flex-col items-center"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 120, damping: 16, delay: colDelay }}
              whileHover={{ y: -5 }}
            >
              <Link
                to={`/user/${user.userId}`}
                className="flex w-full flex-col items-center"
              >
                {/* Avatar */}
                <m.div
                  className="relative"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 200, damping: 14, delay: colDelay + 0.1 }}
                >
                  {meta.crown && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 text-lg sm:text-2xl">
                      👑
                    </div>
                  )}
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    onError={(e) => {
                      e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                        user.name,
                      )}&background=fc4c02&color=fff`;
                    }}
                    className={`rounded-full object-cover ring-4 ${meta.ring} ${meta.avatar}`}
                  />
                  <span className="absolute -bottom-1 -right-1 text-base sm:text-xl">
                    {meta.medal}
                  </span>
                </m.div>

                {/* Name + metric */}
                <div className="mt-2 flex max-w-full items-center gap-1 px-1">
                  <span className="truncate text-sm font-bold text-ink sm:text-base">
                    {user.name}
                  </span>
                  {isYou && (
                    <span className="shrink-0 rounded-full bg-brand-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-brand-500">
                      You
                    </span>
                  )}
                </div>
                <div className="text-base font-black tracking-tight text-gradient-brand sm:text-2xl">
                  {primary}
                </div>
                <div className="text-[11px] text-ink-muted">{secondary}</div>
                {user.currentStreak > 2 && (
                  <div className="mt-1 text-xs font-semibold text-ink-secondary">
                    🔥 {user.currentStreak}
                  </div>
                )}

                {/* Pedestal */}
                <div className={`relative mt-2 w-full ${meta.pedH}`}>
                  <m.div
                    className={`absolute inset-0 rounded-t-xl ${meta.ped}`}
                    style={{ transformOrigin: "bottom" }}
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ type: "spring", stiffness: 140, damping: 18, delay: pedDelay }}
                  >
                    {meta.glow && (
                      <div className="absolute inset-x-0 top-0 h-1/2 rounded-t-xl bg-gradient-to-b from-white/25 to-transparent" />
                    )}
                  </m.div>
                  <span
                    className={`absolute inset-x-0 top-1.5 text-center text-2xl font-black sm:top-3 sm:text-4xl ${meta.num}`}
                  >
                    {rank}
                  </span>
                </div>
              </Link>
            </m.div>
          );
        })}
      </div>
    </div>
  );
};
