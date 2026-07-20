import React, { useMemo, useState } from "react";
import { DailyRecord } from "../types";
import { CHALLENGE_START_DATE, CHALLENGE_DURATION_DAYS } from "../constants";
import { generateChallengeDates } from "../utils/dateUtils";

interface Props {
  dailyRecords: Record<string, DailyRecord>;
  challengeStart?: string;
}

type CellState = "upcoming" | "empty" | "attempt" | "t1" | "t2" | "t3" | "t4";

interface Cell {
  date: string;
  distance: number;
  completed: boolean;
  state: CellState;
  isToday: boolean;
  label: string;
  status: string;
}

const STATE_VAR: Record<CellState, string> = {
  upcoming: "transparent",
  empty: "var(--hm-empty)",
  attempt: "var(--hm-attempt)",
  t1: "var(--hm-1)",
  t2: "var(--hm-2)",
  t3: "var(--hm-3)",
  t4: "var(--hm-4)",
};

const localToday = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
};

const mondayIndex = (dateStr: string): number => {
  const [y, m, d] = dateStr.split("-").map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
};

const classify = (dist: number): CellState => {
  if (dist <= 0) return "empty";
  if (dist < 1000) return "attempt";
  if (dist < 2000) return "t1";
  if (dist < 4000) return "t2";
  if (dist < 7000) return "t3";
  return "t4";
};

const labelOf = (dateStr: string): string => {
  const [, m, d] = dateStr.split("-").map(Number);
  return new Date(2000, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
};

const monthLabel = (dateStr: string): string => {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short" });
};

const WEEKDAYS = ["Mon", "", "Wed", "", "Fri", "", "Sun"];

export const ActivityCalendar: React.FC<Props> = ({
  dailyRecords,
  challengeStart = CHALLENGE_START_DATE,
}) => {
  const [hovered, setHovered] = useState<Cell | null>(null);

  const { weeks, months, counts, tracked } = useMemo(() => {
    const today = localToday();
    const allDates = generateChallengeDates(
      challengeStart,
      CHALLENGE_DURATION_DAYS,
    );

    const cells: Cell[] = allDates.map((date) => {
      const record = dailyRecords[date];
      const distance = record?.totalDistance ?? 0;
      const upcoming = date > today;
      const completed = !!record?.isCompleted;
      const state: CellState = upcoming ? "upcoming" : classify(distance);
      const status = upcoming
        ? "Upcoming"
        : completed
          ? "Completed"
          : distance > 0
            ? "Under target"
            : "Rest / missed";
      return {
        date,
        distance,
        completed,
        state,
        isToday: date === today,
        label: labelOf(date),
        status,
      };
    });

    const counts = { completed: 0, attempt: 0, rest: 0, upcoming: 0 };
    cells.forEach((c) => {
      if (c.state === "upcoming") counts.upcoming++;
      else if (c.state === "attempt") counts.attempt++;
      else if (c.state === "empty") counts.rest++;
      else counts.completed++;
    });
    const tracked = counts.completed + counts.attempt + counts.rest;

    const weeks: (Cell | null)[][] = [];
    let week: (Cell | null)[] = new Array(7).fill(null);
    cells.forEach((cell) => {
      const wd = mondayIndex(cell.date);
      if (wd === 0 && week.some(Boolean)) {
        weeks.push(week);
        week = new Array(7).fill(null);
      }
      week[wd] = cell;
    });
    if (week.some(Boolean)) weeks.push(week);

    let prevMonth = "";
    const months = weeks.map((w) => {
      const first = w.find(Boolean);
      const label = first ? monthLabel(first.date) : "";
      if (label && label !== prevMonth) {
        prevMonth = label;
        return label;
      }
      return "";
    });

    return { weeks, months, counts, tracked };
  }, [dailyRecords, challengeStart]);

  const legend: { key: CellState; label: string; count: number }[] = [
    { key: "t3", label: "Completed", count: counts.completed },
    { key: "attempt", label: "Under 1 km", count: counts.attempt },
    { key: "empty", label: "Rest / missed", count: counts.rest },
    { key: "upcoming", label: "Upcoming", count: counts.upcoming },
  ];

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 lg:flex-row lg:gap-8">
      {/* Grid */}
      <div
        className="min-w-0 overflow-x-auto pb-1 lg:shrink-0"
        onMouseLeave={() => setHovered(null)}
      >
        <div className="min-w-max">
          {/* Month labels */}
          <div className="mb-1 flex pl-9 text-[11px] font-medium text-ink-muted">
            {months.map((label, i) => (
              <div key={i} style={{ minWidth: 18, width: 18 }}>
                {label}
              </div>
            ))}
          </div>

          <div className="flex">
            {/* Weekday labels */}
            <div className="mr-1 flex w-8 flex-col gap-[3px] pt-[1px] text-[10px] text-ink-muted">
              {WEEKDAYS.map((d, i) => (
                <div key={i} className="flex h-[15px] items-center">
                  {d}
                </div>
              ))}
            </div>

            {/* Week columns */}
            <div className="flex gap-[3px]">
              {weeks.map((week, wi) => (
                <div key={wi} className="flex flex-col gap-[3px]">
                  {week.map((cell, di) =>
                    cell ? (
                      <button
                        key={di}
                        type="button"
                        aria-label={`${cell.label}: ${cell.status}`}
                        onMouseEnter={() => setHovered(cell)}
                        onFocus={() => setHovered(cell)}
                        onClick={() => setHovered(cell)}
                        className={`h-[15px] w-[15px] rounded-[4px] transition-transform duration-150 hover:scale-125 focus:scale-125 focus:outline-none ${
                          cell.state === "upcoming"
                            ? "border border-dashed border-hairline"
                            : ""
                        } ${cell.isToday ? "ring-2 ring-brand-500 ring-offset-1 ring-offset-card" : ""}`}
                        style={{
                          backgroundColor: STATE_VAR[cell.state],
                          boxShadow:
                            cell.state === "upcoming"
                              ? undefined
                              : "inset 0 0 0 1px var(--surface-ring)",
                        }}
                      />
                    ) : (
                      <div key={di} className="h-[15px] w-[15px]" />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Intensity key */}
          <div className="mt-4 flex items-center gap-1.5 pl-9 text-[11px] text-ink-muted">
            <span>Less</span>
            {(["empty", "t1", "t2", "t3", "t4"] as CellState[]).map((s) => (
              <span
                key={s}
                className="h-[13px] w-[13px] rounded-[3px]"
                style={{
                  backgroundColor: STATE_VAR[s],
                  boxShadow: "inset 0 0 0 1px var(--surface-ring)",
                }}
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>

      {/* Insights / readout — fills the space and replaces the clipped tooltip */}
      <aside className="flex flex-col justify-center gap-5 lg:flex-1 lg:border-l lg:border-hairline lg:pl-8">
        <div className="min-h-[104px]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            {hovered ? "Selected day" : "This challenge"}
          </div>
          {hovered ? (
            <>
              <div className="mt-1 text-xl font-black text-ink">
                {hovered.label}
              </div>
              {hovered.state !== "upcoming" && (
                <div className="tabular-nums text-ink-secondary">
                  {(hovered.distance / 1000).toFixed(2)} km
                </div>
              )}
              <div
                className={`mt-0.5 text-sm font-semibold ${
                  hovered.completed
                    ? "text-good"
                    : hovered.state === "attempt"
                      ? "text-warn"
                      : "text-ink-muted"
                }`}
              >
                {hovered.status}
              </div>
            </>
          ) : (
            <>
              <div className="mt-1 text-3xl font-black text-ink">
                {counts.completed}
                <span className="text-lg font-bold text-ink-muted">
                  {" "}
                  / {tracked}
                </span>
              </div>
              <div className="text-sm text-ink-secondary">
                days completed so far
              </div>
              <div className="mt-1 text-xs text-ink-muted">
                Hover or tap a square for details
              </div>
            </>
          )}
        </div>

        {/* Counts (also the colour legend) */}
        <div className="space-y-2">
          {legend.map((row) => (
            <div key={row.key} className="flex items-center gap-2.5 text-sm">
              <span
                className={`h-3.5 w-3.5 rounded-[4px] ${
                  row.key === "upcoming"
                    ? "border border-dashed border-hairline"
                    : ""
                }`}
                style={{
                  backgroundColor: STATE_VAR[row.key],
                  boxShadow:
                    row.key === "upcoming"
                      ? undefined
                      : "inset 0 0 0 1px var(--surface-ring)",
                }}
              />
              <span className="flex-1 text-ink-secondary">{row.label}</span>
              <span className="tabular-nums font-bold text-ink">{row.count}</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
};
