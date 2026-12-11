"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { PRIORITY_DOT } from "@/components/ui/badge";
import { TaskList } from "@/components/tasks/TaskRow";
import { useTaskDialog } from "@/components/tasks/TaskDialog";
import { useTasks } from "@/lib/hooks/queries";
import { addDays, dayKey, plural, startOfDay } from "@/lib/format";
import { PRIORITIES, type Priority, type Task } from "@/lib/types";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Load = { label: string; min: number; shade: string };
const LOADS: Load[] = [
  { label: "Free", min: 0, shade: "transparent" },
  { label: "Light", min: 1, shade: "color-mix(in oklab, var(--accent) 7%, var(--surface))" },
  { label: "Busy", min: 3, shade: "color-mix(in oklab, var(--accent) 16%, var(--surface))" },
  { label: "Packed", min: 5, shade: "color-mix(in oklab, var(--accent) 28%, var(--surface))" },
];
const loadOf = (n: number) => [...LOADS].reverse().find((l) => n >= l.min) ?? LOADS[0];

const emptyCounts = (): Record<Priority, number> => ({ high: 0, medium: 0, low: 0, no_priority: 0 });

export default function CalendarPage() {
  const { openNew } = useTaskDialog();
  const today = useMemo(() => startOfDay(new Date()), []);
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(dayKey(today));

  // 6 full weeks, Monday first, so the grid never jumps in height.
  const gridStart = useMemo(() => {
    const first = new Date(cursor);
    const offset = (first.getDay() + 6) % 7;
    return addDays(first, -offset);
  }, [cursor]);
  const cells = useMemo(() => Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)), [gridStart]);

  const { data, isLoading, isError, refetch } = useTasks({
    status: "all",
    from: gridStart.toISOString(),
    to: addDays(gridStart, 42).toISOString(),
    limit: 1000,
  });

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of data ?? []) {
      if (!t.dueDate) continue;
      const k = dayKey(new Date(t.dueDate));
      map.set(k, [...(map.get(k) ?? []), t]);
    }
    return map;
  }, [data]);

  const inMonth = (d: Date) => d.getMonth() === cursor.getMonth();
  const monthDays = cells.filter(inMonth);
  const monthTasks = monthDays.flatMap((d) => byDay.get(dayKey(d)) ?? []);
  const busiest = monthDays.reduce<{ d: Date; n: number } | null>((best, d) => {
    const n = (byDay.get(dayKey(d)) ?? []).length;
    return n > (best?.n ?? 0) ? { d, n } : best;
  }, null);
  const monthHigh = monthTasks.filter((t) => t.priority === "high" && !t.completed).length;
  const monthDone = monthTasks.filter((t) => t.completed).length;

  const selectedTasks = (byDay.get(selected) ?? []).slice().sort((a, b) => Number(a.completed) - Number(b.completed));
  const selectedDate = new Date(`${selected}T12:00:00`);
  const selectedCounts = selectedTasks.reduce((acc, t) => ({ ...acc, [t.priority]: acc[t.priority] + 1 }), emptyCounts());

  const go = (delta: number) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1));
  const title = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        description="See how busy each day is at a glance."
        actions={
          <>
            <Button variant="secondary" onClick={() => { setCursor(new Date(today.getFullYear(), today.getMonth(), 1)); setSelected(dayKey(today)); }}>
              Today
            </Button>
            <div className="flex items-center gap-1">
              <Button variant="secondary" size="icon" onClick={() => go(-1)} aria-label="Previous month"><ChevronLeft aria-hidden /></Button>
              <Button variant="secondary" size="icon" onClick={() => go(1)} aria-label="Next month"><ChevronRight aria-hidden /></Button>
            </div>
          </>
        }
      />

      <section aria-label="Month summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Scheduled", plural(monthTasks.length, "task")],
          ["Completed", `${monthDone} of ${monthTasks.length}`],
          ["Busiest day", busiest ? `${busiest.d.toLocaleDateString(undefined, { day: "numeric", month: "short" })} · ${busiest.n}` : "–"],
          ["High priority open", String(monthHigh)],
        ].map(([label, value]) => (
          <Card key={label} className="px-4 py-3">
            <p className="text-micro text-muted">{label}</p>
            <p className="font-display text-lead font-semibold tnum text-ink">{isLoading ? "…" : value}</p>
          </Card>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="font-display text-title font-semibold">{title}</h2>
            <ul className="hidden items-center gap-3 text-micro text-muted sm:flex" aria-label="Legend">
              {LOADS.map((l) => (
                <li key={l.label} className="flex items-center gap-1.5">
                  <span className="size-3 rounded-[0.25rem] border border-line" style={{ background: l.shade === "transparent" ? "var(--surface)" : l.shade }} aria-hidden />
                  {l.label}{l.min > 0 && <span className="text-faint">{l.min}+</span>}
                </li>
              ))}
            </ul>
          </div>

          <div role="grid" aria-label={`${title} calendar`} aria-busy={isLoading}>
            <div role="row" className="grid grid-cols-7 border-b border-line bg-surface-2/50">
              {WEEKDAYS.map((d) => (
                <div key={d} role="columnheader" className="px-2 py-2 text-center text-micro font-medium text-muted">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {cells.map((d, i) => {
                const k = dayKey(d);
                const tasks = byDay.get(k) ?? [];
                const counts = tasks.reduce((acc, t) => ({ ...acc, [t.priority]: acc[t.priority] + 1 }), emptyCounts());
                const open = tasks.filter((t) => !t.completed).length;
                const load = loadOf(tasks.length);
                const isToday = k === dayKey(today);
                const isSel = k === selected;
                const label = `${d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}: ${tasks.length ? `${plural(tasks.length, "task")}${counts.high ? `, ${counts.high} high priority` : ""}` : "free"}`;
                return (
                  <button
                    key={k}
                    role="gridcell"
                    aria-label={label}
                    aria-selected={isSel}
                    onClick={() => setSelected(k)}
                    onDoubleClick={() => openNew({ dueDate: new Date(`${k}T12:00:00`).toISOString() })}
                    style={{ background: isSel ? undefined : load.shade }}
                    className={cn(
                      "relative flex h-[4.25rem] flex-col items-stretch gap-1 border-b border-e border-line p-1.5 text-start transition-colors hover:bg-accent-soft sm:h-24 sm:p-2",
                      i % 7 === 6 && "border-e-0",
                      i >= 35 && "border-b-0",
                      !inMonth(d) && "opacity-45",
                      isSel && "bg-accent-soft shadow-[inset_0_0_0_2px_var(--accent)]",
                    )}
                  >
                    <span className="flex items-center justify-between">
                      <span className={cn("flex size-6 items-center justify-center rounded-full text-caption font-medium tnum", isToday ? "bg-accent text-on-accent" : "text-ink-2")}>
                        {d.getDate()}
                      </span>
                      {tasks.length > 0 && (
                        <span className="rounded-full bg-surface px-1.5 text-micro font-semibold tnum text-ink-2 shadow-card sm:px-2">{tasks.length}</span>
                      )}
                    </span>
                    {tasks.length > 0 && (
                      <>
                        {/* priority split bar */}
                        <span className="mt-auto flex h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                          {PRIORITIES.map((p) =>
                            counts[p.value] ? <span key={p.value} className={PRIORITY_DOT[p.value]} style={{ width: `${(counts[p.value] / tasks.length) * 100}%` }} /> : null,
                          )}
                        </span>
                        <span className="hidden items-center gap-2 text-micro tnum text-muted sm:flex" aria-hidden>
                          {PRIORITIES.map((p) =>
                            counts[p.value] ? (
                              <span key={p.value} className="inline-flex items-center gap-1">
                                <span className={cn("size-1.5 rounded-full", PRIORITY_DOT[p.value])} />{counts[p.value]}
                              </span>
                            ) : null,
                          )}
                          {open === 0 && <span className="ms-auto text-success-ink">✓</span>}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          {isError && (
            <p role="alert" className="border-t border-line px-4 py-3 text-caption text-danger-ink">
              Couldn&apos;t load tasks for this month. <button onClick={() => refetch()} className="font-medium underline">Try again</button>
            </p>
          )}
        </Card>

        {/* day detail */}
        <Card className="self-start xl:sticky xl:top-20">
          <div className="border-b border-line px-5 py-4">
            <p className="text-micro text-muted">{dayKey(selectedDate) === dayKey(today) ? "Today" : selectedDate.toLocaleDateString(undefined, { weekday: "long" })}</p>
            <h2 className="font-display text-title font-semibold">{selectedDate.toLocaleDateString(undefined, { day: "numeric", month: "long" })}</h2>
            <div className="mt-3 grid grid-cols-4 gap-2" aria-label="Tasks by priority">
              {PRIORITIES.map((p) => (
                <div key={p.value} className="rounded-control bg-surface-2 px-2 py-1.5 text-center">
                  <p className="flex items-center justify-center gap-1 text-micro text-muted">
                    <span className={cn("size-1.5 rounded-full", PRIORITY_DOT[p.value])} aria-hidden />{p.label}
                  </p>
                  <p className="font-display text-lead font-semibold tnum text-ink">{selectedCounts[p.value]}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-caption text-muted">
              {loadOf(selectedTasks.length).label} day
              {selectedTasks.length > 0 && ` · ${selectedTasks.filter((t) => t.completed).length} of ${selectedTasks.length} done`}
            </p>
          </div>
          {isLoading ? (
            <CardBody className="space-y-3"><Skeleton className="h-10" /><Skeleton className="h-10" /></CardBody>
          ) : selectedTasks.length === 0 ? (
            <Empty icon={<Plus />} title="A free day" body="Nothing is due. Plan something or leave it open." className="py-8" />
          ) : (
            <TaskList tasks={selectedTasks} showDue={false} />
          )}
          <div className="border-t border-line p-3">
            <Button variant="secondary" className="w-full" onClick={() => openNew({ dueDate: new Date(`${selected}T12:00:00`).toISOString() })}>
              <Plus aria-hidden /> Add task on this day
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
