import React from "react";

type Tone = "default" | "brand" | "good";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  subValue?: string;
  icon?: React.ReactNode;
  tone?: Tone;
  className?: string;
}

const toneStyles: Record<Tone, string> = {
  default:
    "bg-card border border-hairline text-ink hover:border-brand-400/40",
  brand:
    "bg-gradient-brand text-white border border-brand-600/40 glow-brand",
  good: "bg-card border border-hairline text-ink hover:border-good/40",
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subValue,
  icon,
  tone = "default",
  className = "",
}) => {
  const isBrand = tone === "brand";

  return (
    <div
      className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl p-5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:p-6 ${toneStyles[tone]} ${className}`}
    >
      <div className="mb-6 flex items-start justify-between gap-3">
        <h3
          className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${
            isBrand ? "text-white/80" : "text-ink-muted"
          }`}
        >
          {label}
        </h3>
        {icon && (
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isBrand
                ? "bg-white/15 text-white"
                : tone === "good"
                  ? "bg-good/10 text-good"
                  : "bg-brand-500/10 text-brand-500"
            }`}
          >
            {icon}
          </div>
        )}
      </div>

      <div>
        <div
          className={`text-3xl font-black leading-none tracking-tight sm:text-4xl ${
            isBrand ? "text-white" : "text-ink"
          }`}
        >
          {value}
        </div>
        {subValue && (
          <div
            className={`mt-2 text-sm ${
              isBrand ? "text-white/75" : "text-ink-secondary"
            }`}
          >
            {subValue}
          </div>
        )}
      </div>
    </div>
  );
};
