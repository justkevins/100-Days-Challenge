import React, { useId, useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { DailyRecord } from "../types";
import { CHALLENGE_START_DATE } from "../constants";
import { useTheme } from "../contexts/ThemeContext";

interface Props {
  dailyRecords: Record<string, DailyRecord>;
  challengeStart?: string;
}

const DAY_MS = 86400000;
const WEEKLY_MIN_KM = 7; // 1 km × 7 days

const ChartTooltip: React.FC<any> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-lg bg-elevated px-3 py-2 text-xs shadow-xl ring-1 ring-hairline">
      <div className="font-semibold text-ink">
        {p.label} · {p.range}
      </div>
      <div className="tabular-nums text-ink-secondary">{p.km.toFixed(1)} km</div>
      <div className="tabular-nums text-ink-muted">
        {p.completed}/{p.days} days on target
      </div>
    </div>
  );
};

const Chip: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex-1 rounded-xl bg-inset px-3 py-2 text-center">
    <div className="text-base font-black tabular-nums text-ink sm:text-lg">
      {value}
    </div>
    <div className="text-[10px] uppercase tracking-wide text-ink-muted">
      {label}
    </div>
  </div>
);

export const DailyDistanceChart: React.FC<Props> = ({
  dailyRecords,
  challengeStart = CHALLENGE_START_DATE,
}) => {
  const { isDark } = useTheme();
  const gid = useId();

  const start = useMemo(() => {
    const [y, m, d] = challengeStart.split("-").map(Number);
    return new Date(y, m - 1, d);
  }, [challengeStart]);

  const data = useMemo(() => {
    const weeks = new Map<number, { km: number; completed: number; days: number }>();
    Object.values(dailyRecords).forEach((r) => {
      const [y, m, d] = r.date.split("-").map(Number);
      const wi = Math.floor((new Date(y, m - 1, d).getTime() - start.getTime()) / (7 * DAY_MS));
      if (wi < 0) return;
      const w = weeks.get(wi) ?? { km: 0, completed: 0, days: 0 };
      w.km += r.totalDistance / 1000;
      w.days++;
      if (r.isCompleted) w.completed++;
      weeks.set(wi, w);
    });

    const fmt = (dt: Date) =>
      dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });

    return [...weeks.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([wi, w]) => {
        const s = new Date(start.getTime() + wi * 7 * DAY_MS);
        const e = new Date(s.getTime() + 6 * DAY_MS);
        return {
          label: `W${wi + 1}`,
          range: `${fmt(s)} – ${fmt(e)}`,
          km: Number(w.km.toFixed(1)),
          completed: w.completed,
          days: w.days,
        };
      });
  }, [dailyRecords, start]);

  const total = data.reduce((s, d) => s + d.km, 0);
  const avg = data.length ? total / data.length : 0;
  const best = data.reduce((m, d) => Math.max(m, d.km), 0);

  const brand = "#fc4c02";
  const axisColor = isDark ? "#71717a" : "#8a8a95";
  const interval = data.length > 9 ? 1 : 0;

  return (
    <div>
      <div className="mb-4">
        <h3 className="text-lg font-bold text-ink">Weekly distance</h3>
        <p className="text-xs text-ink-muted">
          Kilometres logged each week — dashed line is the {WEEKLY_MIN_KM} km weekly minimum
        </p>
      </div>

      {/* Summary strip */}
      <div className="mb-4 flex gap-2">
        <Chip label="Total km" value={total.toFixed(1)} />
        <Chip label="Avg / week" value={avg.toFixed(1)} />
        <Chip label="Best week" value={best.toFixed(1)} />
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 12, right: 10, left: 6, bottom: 0 }}>
            <defs>
              <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fb8039" />
                <stop offset="100%" stopColor={brand} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="label"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              interval={interval}
              tick={{ fill: axisColor }}
            />
            <YAxis hide domain={[0, "dataMax"]} />
            <ReferenceLine
              y={WEEKLY_MIN_KM}
              stroke={axisColor}
              strokeDasharray="4 4"
              strokeOpacity={0.6}
            />
            <Tooltip
              content={<ChartTooltip />}
              cursor={{ fill: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)" }}
            />
            <Bar dataKey="km" radius={[5, 5, 0, 0]} maxBarSize={38} fill={`url(#${gid})`} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
