"use client";

import Link from "next/link";
import { dayKey } from "@/lib/format";
import type { Overview } from "@/lib/types";
import { cn } from "@/lib/utils";

export function WeekStrip({ week }: { week: Overview["week"] }) {
  const today = dayKey(new Date());
  const max = Math.max(1, ...week.map((d) => d.total));
  return (
    <ul className="grid grid-cols-7 gap-1.5">
      {week.map((d) => {
        const date = new Date(`${d.date}T12:00:00`);
        const isToday = d.date === today;
        const pct = d.total ? (d.completed / d.total) * 100 : 0;
        return (
          <li key={d.date}>
            <Link
              href="/calendar"
              aria-label={`${date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}: ${d.completed} of ${d.total} done`}
              className={cn(
                "press flex flex-col items-center gap-1.5 rounded-control px-1 py-2 hover:bg-surface-2",
                isToday && "bg-accent-soft hover:bg-accent-soft",
              )}
            >
              <span className={cn("text-micro", isToday ? "font-semibold text-accent-ink" : "text-muted")}>
                {date.toLocaleDateString(undefined, { weekday: "narrow" })}
              </span>
              <span className="relative flex h-14 w-5 items-end overflow-hidden rounded-full bg-surface-3">
                <span className="relative w-full rounded-full bg-accent/25" style={{ height: `${(d.total / max) * 100}%` }}>
                  <span className="absolute inset-x-0 bottom-0 rounded-full bg-accent" style={{ height: `${pct}%` }} />
                </span>
              </span>
              <span className={cn("text-caption font-medium tnum", isToday ? "text-accent-ink" : "text-ink-2")}>{date.getDate()}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
