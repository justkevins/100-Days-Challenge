import React from "react";

/**
 * The Stride100 logo lives here and nowhere else. Swapping the mark below
 * changes it across the nav, footer, share card, and (mirror the paths into
 * the favicon data-URI in index.html) the browser tab.
 *
 * Current mark: "Route" — a path climbing to the goal marker (the 100-day journey).
 */

interface LogoMarkProps {
  className?: string;
  decorative?: boolean;
}

export const LogoMark: React.FC<LogoMarkProps> = ({
  className = "h-9 w-9",
  decorative = false,
}) => {
  const id = React.useId();
  const a11y = decorative
    ? { "aria-hidden": true as const }
    : { role: "img" as const, "aria-label": "Stride100" };

  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" {...a11y}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fb8039" />
          <stop offset="1" stopColor="#fc4c02" />
        </linearGradient>
      </defs>
      {/* the climbing route */}
      <polyline
        points="20,74 40,58 56,66 80,30"
        fill="none"
        stroke={`url(#${id})`}
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* start point */}
      <circle cx="20" cy="74" r="5.5" fill={`url(#${id})`} opacity="0.5" />
      {/* goal marker */}
      <circle cx="80" cy="30" r="9" fill={`url(#${id})`} />
    </svg>
  );
};

interface LogoProps {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
  showWordmark?: boolean;
}

export const Logo: React.FC<LogoProps> = ({
  className = "",
  markClassName = "h-9 w-9",
  wordmarkClassName = "text-xl",
  showWordmark = true,
}) => (
  <span className={`inline-flex items-center gap-2.5 ${className}`}>
    <LogoMark className={markClassName} decorative={showWordmark} />
    {showWordmark && (
      <span
        className={`font-extrabold uppercase tracking-[0.05em] text-ink ${wordmarkClassName}`}
      >
        Stride<span className="text-gradient-brand">100</span>
      </span>
    )}
  </span>
);
