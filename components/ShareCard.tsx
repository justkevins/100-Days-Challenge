import React, { useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { UserStats } from "../types";
import { formatDistance, getIstToday, challengeDayNumber } from "../utils/dateUtils";
import { initialsAvatar } from "../utils/avatar";
import { CHALLENGE_START_DATE } from "../constants";
import { LogoMark } from "./Logo";

interface Props {
  stats: UserStats;
  rank?: number | null;
  dayDisplay: string;
}

const Stat: React.FC<{ value: string; label: string; accent?: boolean }> = ({
  value,
  label,
  accent,
}) => (
  <div className="rounded-2xl bg-white/[0.04] px-4 py-3 ring-1 ring-white/10">
    <div
      className="text-3xl font-black leading-none tracking-tight"
      style={{ color: accent ? "#fb8039" : "#fafafa" }}
    >
      {value}
    </div>
    <div className="mt-1 text-[11px] uppercase tracking-wide text-white/50">
      {label}
    </div>
  </div>
);

export const ShareCard: React.FC<Props> = ({ stats, rank, dayDisplay }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [start, setStart] = useState(CHALLENGE_START_DATE);
  const [copied, setCopied] = useState(false);

  // Real challenge start (admin-editable) so the #HDOR day number is correct.
  useEffect(() => {
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => c?.challengeStartDate && setStart(c.challengeStartDate))
      .catch(() => {});
  }, []);

  // #HDOR<day>-<today km>/<total km> — the WhatsApp caption.
  const km = (m: number) => +(m / 1000).toFixed(1);
  const today = getIstToday();
  const dayNum = challengeDayNumber(today, start);
  const todayKm = km(stats.dailyRecords?.[today]?.totalDistance ?? 0);
  const caption = `#HDOR${dayNum}-${todayKm}/${km(stats.totalDistance)}`;

  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — the text is visible to copy manually */
    }
  };

  const handleDownload = async () => {
    if (!cardRef.current) return;
    setBusy(true);
    try {
      const dataUrl = await toPng(cardRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: "#0a0a0b",
      });
      const link = document.createElement("a");
      link.download = `stride100-${stats.name
        .replace(/\s+/g, "-")
        .toLowerCase()}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error("Share card export failed:", err);
      alert(
        "Could not generate the image (the avatar host may block downloads). Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const consistency = Math.round(stats.completionRate);

  return (
    <div className="flex flex-col items-center gap-4">
      {/* The exportable graphic — deterministic dark styling */}
      <div
        ref={cardRef}
        className="w-full max-w-sm overflow-hidden rounded-3xl p-6"
        style={{
          background:
            "radial-gradient(120% 120% at 100% 0%, rgba(252,76,2,0.22), transparent 45%), linear-gradient(160deg, #141416, #0a0a0b)",
          border: "1px solid rgba(252,76,2,0.35)",
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LogoMark className="h-7 w-7" decorative />
            <span className="font-black text-white">
              Stride<span style={{ color: "#fb8039" }}>100</span>
            </span>
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/50">
            {dayDisplay}
          </span>
        </div>

        <div className="mt-6 flex items-center gap-4">
          <img
            src={stats.avatarUrl}
            alt={stats.name}
            crossOrigin="anonymous"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = initialsAvatar(stats.name);
            }}
            className="h-16 w-16 rounded-full object-cover"
            style={{ boxShadow: "0 0 0 3px rgba(252,76,2,0.5)" }}
          />
          <div>
            <div className="text-xl font-black text-white">{stats.name}</div>
            {rank != null && (
              <div className="text-sm font-semibold" style={{ color: "#fb8039" }}>
                Rank #{rank} · {stats.currentStreak}🔥 streak
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <Stat value={String(stats.completedDays)} label="Days completed" accent />
          <Stat value={formatDistance(stats.totalDistance)} label="Total km" />
          <Stat value={String(stats.longestStreak)} label="Best streak" />
          <Stat value={`${consistency}%`} label="Consistency" />
        </div>

        <div className="mt-5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, consistency)}%`,
                background: "linear-gradient(90deg,#fc4c02,#fb8039)",
              }}
            />
          </div>
          <p className="mt-3 text-center text-[11px] text-white/40">
            100 days · 1 km a day · stride100
          </p>
        </div>
      </div>

      <button
        onClick={handleDownload}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-xl border border-hairline bg-card px-4 py-2 text-sm font-semibold text-ink transition-colors hover:border-brand-400/50 hover:text-brand-500 disabled:opacity-60"
      >
        {busy ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-400/40 border-t-brand-500" />
        ) : (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
          </svg>
        )}
        {busy ? "Generating…" : "Download share card"}
      </button>

      {/* WhatsApp caption */}
      <div className="flex w-full max-w-sm items-center gap-2 rounded-xl border border-hairline bg-inset px-3 py-2">
        <code className="flex-1 truncate font-mono text-sm text-ink" title={caption}>
          {caption}
        </code>
        <button
          onClick={copyCaption}
          className="shrink-0 rounded-lg bg-card px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:text-brand-500"
        >
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
    </div>
  );
};
