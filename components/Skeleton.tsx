import React from "react";

export const Skeleton: React.FC<{ className?: string }> = ({
  className = "",
}) => <div className={`skeleton rounded-lg ${className}`} aria-hidden="true" />;

/** Full-page shimmer placeholder for the leaderboard while data loads. */
export const LeaderboardSkeleton: React.FC = () => (
  <div className="space-y-8">
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <Skeleton key={i} className="h-32 rounded-2xl" />
      ))}
    </div>
    <Skeleton className="h-40 rounded-2xl" />
    <div className="space-y-3">
      <Skeleton className="h-14 rounded-2xl" />
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-16 rounded-xl" />
      ))}
    </div>
  </div>
);
