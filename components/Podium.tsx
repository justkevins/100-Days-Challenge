import React from "react";
import { Link } from "react-router-dom";
import { m } from "motion/react";
import { UserStats } from "../types";
import { formatDistance } from "../utils/dateUtils";
import { initialsAvatar } from "../utils/avatar";

interface Props {
  top: UserStats[]; // up to 3, already in rank order (index 0 = 1st)
  sortBy: "consistency" | "distance";
  loggedInUserId?: string | number | null;
}

const RANK = [
  {
    // 1st
    metal: "#f5b301",
    label: "Champion",
    ring: "ring-[#f5b301]",
    card: "border-[#f5b301]/40 bg-gradient-to-r from-[#f5b301]/[0.12] to-transparent shadow-md shadow-[#f5b301]/10",
    metric: "text-gradient-brand",
  },
  {
    // 2nd
    metal: "#9aa4b2",
    label: "Runner-up",
    ring: "ring-[#9aa4b2]",
    card: "border-hairline bg-card",
    metric: "text-ink",
  },
  {
    // 3rd
    metal: "#c2703f",
    label: "Third",
    ring: "ring-[#c2703f]",
    card: "border-hairline bg-card",
    metric: "text-ink",
  },
];

export const Podium: React.FC<Props> = ({ top, sortBy, loggedInUserId }) => {
  if (top.length < 3) return null;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3">
      {top.map((user, i) => {
        const meta = RANK[i];
        const rank = i + 1;
        const isYou = String(loggedInUserId) === String(user.userId);
        const primary =
          sortBy === "distance"
            ? `${formatDistance(user.totalDistance)} km`
            : `${user.completedDays} days`;
        const secondary =
          sortBy === "distance"
            ? `${user.completedDays} days`
            : `${formatDistance(user.totalDistance)} km`;

        return (
          <m.div
            key={user.userId}
            initial={{ opacity: 0, x: -14 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: "spring", stiffness: 140, damping: 18, delay: i * 0.08 }}
            whileHover={{ scale: 1.01 }}
          >
            <Link
              to={`/user/${user.userId}`}
              className={`group relative flex items-center gap-4 overflow-hidden rounded-2xl border px-5 py-4 transition-colors hover:border-brand-500/50 ${meta.card}`}
            >
              {/* giant rank number anchored to the end */}
              <span
                className="pointer-events-none absolute -right-3 top-1/2 -translate-y-1/2 select-none text-8xl font-black leading-none tracking-tighter opacity-[0.13] sm:text-9xl"
                style={{ color: meta.metal }}
              >
                {rank}
              </span>

              {/* avatar */}
              <img
                src={user.avatarUrl}
                alt={user.name}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = initialsAvatar(user.name);
                }}
                className={`relative h-16 w-16 shrink-0 rounded-full object-cover ring-4 ${meta.ring}`}
              />

              {/* name + label + secondary */}
              <div className="relative min-w-0 flex-1">
                <span
                  className="mb-1 inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: meta.metal, backgroundColor: `${meta.metal}1f` }}
                >
                  {meta.label}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-base font-semibold text-ink">{user.name}</span>
                  {isYou && (
                    <span className="shrink-0 rounded-full bg-brand-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-brand-500">
                      You
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  <span>{secondary}</span>
                  {user.currentStreak > 2 && <span>🔥 {user.currentStreak}</span>}
                </div>
              </div>

              {/* primary metric */}
              <div className={`relative shrink-0 pr-6 text-right text-2xl font-black tracking-tight sm:text-3xl ${meta.metric}`}>
                {primary}
              </div>
            </Link>
          </m.div>
        );
      })}
    </div>
  );
};
