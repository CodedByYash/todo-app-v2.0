"use client";

import { useId, useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { niceMax, useWidth } from "./useMeasure";

const EASE = [0.23, 1, 0.32, 1] as const;

/* ------------------------------------------------------------- Ring */

export function Ring({
  value,
  size = 96,
  stroke = 9,
  color = "var(--accent)",
  children,
  label,
}: {
  value: number; // 0..1
  size?: number;
  stroke?: number;
  color?: string;
  children?: React.ReactNode;
  label: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - v) }}
          transition={{ duration: 0.7, ease: EASE }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------ Donut */

export type Slice = { label: string; value: number; color: string };

export function Donut({
  slices,
  size = 168,
  centerValue,
  centerLabel,
}: {
  slices: Slice[];
  size?: number;
  centerValue: string;
  centerLabel: string;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const stroke = 22;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = total > 0 && slices.filter((s) => s.value > 0).length > 1 ? 3 : 0;
  let offset = 0;
  return (
    <div className="relative inline-flex" style={{ width: size, height: size }} role="img" aria-label={`${centerLabel}: ${slices.map((s) => `${s.label} ${s.value}`).join(", ")}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        {total > 0 &&
          slices.map((s, i) => {
            const len = (s.value / total) * c;
            const dash = Math.max(0, len - gap);
            const el = (
              <motion.circle
                key={s.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={stroke}
                strokeDasharray={`${dash} ${c - dash}`}
                strokeDashoffset={-offset}
                initial={{ opacity: 0 }}
                animate={{ opacity: s.value > 0 ? 1 : 0 }}
                transition={{ duration: 0.4, delay: i * 0.06, ease: EASE }}
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-headline font-semibold leading-none tnum text-ink">{centerValue}</span>
        <span className="mt-1 text-micro text-muted">{centerLabel}</span>
      </div>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; value?: string | number }[] }) {
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2.5 text-caption">
          <span className="size-2.5 rounded-[0.25rem]" style={{ backgroundColor: i.color }} aria-hidden />
          <span className="text-ink-2">{i.label}</span>
          {i.value !== undefined && <span className="ms-auto font-medium tnum text-ink">{i.value}</span>}
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------- Area chart */

export type AreaPoint = { label: string; values: number[] };

export function AreaChart({
  points,
  series,
  height = 240,
  ariaLabel,
  formatX,
}: {
  points: AreaPoint[];
  series: { name: string; color: string }[];
  height?: number;
  ariaLabel: string;
  formatX?: (label: string) => string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { t: 12, r: 12, b: 28, l: 34 };
  const iw = Math.max(10, width - pad.l - pad.r);
  const ih = height - pad.t - pad.b;
  const max = niceMax(Math.max(1, ...points.flatMap((p) => p.values)));
  const x = (i: number) => pad.l + (points.length < 2 ? iw / 2 : (i / (points.length - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t * 10) / 10);
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(iw / 72))));

  const path = (si: number) => {
    const pts = points.map((p, i) => [x(i), y(p.values[si] ?? 0)] as const);
    // monotone-ish smoothing via midpoint quadratic curves
    return pts.reduce((d, [px, py], i) => {
      if (i === 0) return `M${px},${py}`;
      const [qx, qy] = pts[i - 1];
      const mx = (qx + px) / 2;
      return `${d} C${mx},${qy} ${mx},${py} ${px},${py}`;
    }, "");
  };

  return (
    <div ref={ref} className="relative w-full">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={ariaLabel}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rel = (e.clientX - rect.left - pad.l) / iw;
          setHover(Math.min(points.length - 1, Math.max(0, Math.round(rel * (points.length - 1)))));
        }}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.name} id={`${id}-g${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray={t === 0 ? undefined : "3 4"} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-muted text-[11px] tnum">{t}</text>
          </g>
        ))}
        {series.map((s, si) => (
          <g key={s.name}>
            <path d={`${path(si)} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${id}-g${si})`} />
            <motion.path
              d={path(si)}
              fill="none"
              stroke={s.color}
              strokeWidth={2.25}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.8, ease: EASE }}
            />
          </g>
        ))}
        {points.map((p, i) =>
          i % labelEvery === 0 ? (
            <text key={p.label} x={x(i)} y={height - 8} textAnchor="middle" className="fill-muted text-[11px]">
              {formatX ? formatX(p.label) : p.label}
            </text>
          ) : null,
        )}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--line-strong)" />
            {series.map((s, si) => (
              <circle key={s.name} cx={x(hover)} cy={y(points[hover].values[si] ?? 0)} r={4} fill="var(--surface)" stroke={s.color} strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-32 rounded-control border border-line bg-surface px-3 py-2 text-caption shadow-pop"
          style={{ left: Math.min(Math.max(8, x(hover) - 64), width - 144) }}
        >
          <p className="font-medium text-ink">{formatX ? formatX(points[hover].label) : points[hover].label}</p>
          {series.map((s, si) => (
            <p key={s.name} className="mt-0.5 flex items-center gap-2 text-muted">
              <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} aria-hidden />
              {s.name}
              <span className="ms-auto font-medium tnum text-ink">{points[hover].values[si] ?? 0}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------- Bar chart */

export function BarChart({
  data,
  height = 200,
  color = "var(--c1)",
  highlight,
  ariaLabel,
  unit = "completed",
}: {
  data: { label: string; value: number; title?: string }[];
  height?: number;
  color?: string;
  /** index drawn in full colour; the rest are softened. */
  highlight?: number;
  ariaLabel: string;
  unit?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { t: 10, b: 24, l: 4, r: 4 };
  const max = niceMax(Math.max(1, ...data.map((d) => d.value)));
  const ih = height - pad.t - pad.b;
  const slot = (width - pad.l - pad.r) / data.length;
  const bw = Math.max(3, Math.min(34, slot * 0.62));
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(width / 36))));

  return (
    <div ref={ref} className="relative w-full">
      <svg width={width} height={height} role="img" aria-label={ariaLabel} onPointerLeave={() => setHover(null)}>
        <line x1={pad.l} x2={width - pad.r} y1={pad.t + ih} y2={pad.t + ih} stroke="var(--line)" />
        {data.map((d, i) => {
          const h = (d.value / max) * ih;
          const cx = pad.l + slot * i + slot / 2;
          const active = hover === i || highlight === i;
          const dim = (highlight !== undefined || hover !== null) && !active;
          return (
            <g key={`${d.label}-${i}`} onPointerEnter={() => setHover(i)}>
              <rect x={pad.l + slot * i} y={0} width={slot} height={height} fill="transparent" />
              <motion.rect
                x={cx - bw / 2}
                width={bw}
                rx={Math.min(5, bw / 2)}
                fill={color}
                opacity={dim ? 0.35 : 1}
                initial={{ y: pad.t + ih, height: 0 }}
                animate={{ y: pad.t + ih - Math.max(h, d.value > 0 ? 2 : 0), height: Math.max(h, d.value > 0 ? 2 : 0) }}
                transition={{ duration: 0.5, ease: EASE, delay: Math.min(i * 0.012, 0.3) }}
              />
              {i % labelEvery === 0 && (
                <text x={cx} y={height - 6} textAnchor="middle" className="fill-muted text-[11px]">{d.label}</text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-control bg-ink px-2.5 py-1.5 text-micro font-medium text-page shadow-pop"
          style={{ left: pad.l + slot * hover + slot / 2, top: Math.max(0, pad.t + ih - (data[hover].value / max) * ih - 38) }}
        >
          {data[hover].title ?? data[hover].label}: {data[hover].value} {unit}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------ Progress bars */

export function MeterRow({
  label,
  value,
  max,
  color,
  right,
  dot,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
  right?: React.ReactNode;
  dot?: boolean;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-caption">
        <span className="flex min-w-0 items-center gap-2 text-ink-2">
          {dot && <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />}
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 font-medium tnum text-ink">{right ?? value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-3" role="presentation">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
          initial={{ width: 0 }}
          animate={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%` }}
          transition={{ duration: 0.6, ease: EASE }}
        />
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- Heatmap */

/** GitHub-style day grid, weeks as columns. `cells` must be consecutive days. */
export function DayHeatmap({
  cells,
  ariaLabel,
}: {
  cells: { date: string; value: number }[];
  ariaLabel: string;
}) {
  const [hover, setHover] = useState<{ date: string; value: number } | null>(null);
  if (cells.length === 0) return null;
  const max = Math.max(1, ...cells.map((c) => c.value));
  const lead = new Date(`${cells[0].date}T12:00:00`).getDay(); // 0=Sun
  const padded: ({ date: string; value: number } | null)[] = [...Array(lead).fill(null), ...cells];
  const weeks: (typeof padded)[] = [];
  for (let i = 0; i < padded.length; i += 7) weeks.push(padded.slice(i, i + 7));
  const level = (v: number) => (v === 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  const shade = ["var(--surface-3)", "color-mix(in oklab, var(--accent) 28%, var(--surface-3))", "color-mix(in oklab, var(--accent) 50%, var(--surface-3))", "color-mix(in oklab, var(--accent) 75%, var(--surface-3))", "var(--accent)"];

  return (
    <div>
      <div className="scroll-thin overflow-x-auto pb-1" role="img" aria-label={ariaLabel}>
        <div className="flex w-max gap-1">
          {weeks.map((w, wi) => (
            <div key={wi} className="flex flex-col gap-1">
              {w.map((c, di) =>
                c ? (
                  <div
                    key={c.date}
                    onPointerEnter={() => setHover(c)}
                    onPointerLeave={() => setHover(null)}
                    className="size-3.5 rounded-[0.25rem]"
                    style={{ backgroundColor: shade[level(c.value)] }}
                  />
                ) : (
                  <div key={`e${di}`} className="size-3.5" />
                ),
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 text-micro text-muted">
        <span className="min-h-4" aria-live="polite">
          {hover ? `${new Date(`${hover.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}: ${hover.value} completed` : "Hover a day for details"}
        </span>
        <span className="flex items-center gap-1.5">
          Less
          {shade.map((s, i) => (
            <span key={i} className="size-3 rounded-[0.2rem]" style={{ backgroundColor: s }} aria-hidden />
          ))}
          More
        </span>
      </div>
    </div>
  );
}

/* --------------------------------------------------------- Sparkline */

export function Sparkline({ values, color = "var(--accent)", height = 36, width = 96, label }: { values: number[]; color?: string; height?: number; width?: number; label: string }) {
  if (values.length < 2) return <div style={{ width, height }} aria-hidden />;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * width, height - 3 - (v / max) * (height - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg width={width} height={height} role="img" aria-label={label} className="overflow-visible">
      <motion.path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, ease: EASE }} />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={2.75} fill={color} />
    </svg>
  );
}

/* ---------------------------------------------------- Trend indicator */

export function Delta({ current, previous, inverse, className }: { current: number; previous: number; inverse?: boolean; className?: string }) {
  if (previous === 0 && current === 0) return <span className={cn("text-micro text-muted", className)}>No change</span>;
  const pct = previous === 0 ? 100 : Math.round(((current - previous) / previous) * 100);
  const good = inverse ? pct <= 0 : pct >= 0;
  return (
    <span className={cn("inline-flex items-center gap-1 text-micro font-medium tnum", good ? "text-success-ink" : "text-danger-ink", className)}>
      <span aria-hidden>{pct >= 0 ? "▲" : "▼"}</span>
      {Math.abs(pct)}%<span className="sr-only">{pct >= 0 ? " increase" : " decrease"}</span>
      <span className="font-normal text-muted">vs previous</span>
    </span>
  );
}
