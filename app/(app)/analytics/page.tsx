"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock3, Flame, Lightbulb, ListPlus, Target, Timer } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { PriorityPill } from "@/components/ui/badge";
import { AreaChart, BarChart, DayHeatmap, Delta, Donut, Legend, MeterRow, Ring } from "@/components/charts/charts";
import { useInsights } from "@/lib/hooks/queries";
import { useTaskDialog } from "@/components/tasks/TaskDialog";
import { formatDue, plural } from "@/lib/format";
import { priorityLabel, type Insights, type Priority } from "@/lib/types";
import { cn } from "@/lib/utils";

const PRIORITY_COLOR: Record<Priority, string> = {
  high: "var(--p-high)",
  medium: "var(--p-medium)",
  low: "var(--p-low)",
  no_priority: "var(--p-none)",
};
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_LONG = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const hourLabel = (h: number) => (h === 0 ? "12a" : h < 12 ? `${h}a` : h === 12 ? "12p" : `${h - 12}p`);
const hourLong = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const hours = (h: number) => (h === 0 ? "–" : h < 24 ? `${Math.round(h)}h` : `${(h / 24).toFixed(1)}d`);

function buildInsights(d: Insights): { tone: "good" | "warn" | "tip"; text: string }[] {
  const out: { tone: "good" | "warn" | "tip"; text: string }[] = [];
  const bestDay = [...d.byWeekday].sort((a, b) => b.completed - a.completed)[0];
  const bestHour = [...d.byHour].sort((a, b) => b.completed - a.completed)[0];
  if (bestDay?.completed > 0) out.push({ tone: "tip", text: `You finish the most on ${WEEKDAYS_LONG[bestDay.weekday]}. Put your hardest work there.` });
  if (bestHour?.completed > 0) out.push({ tone: "tip", text: `Your peak hour is ${hourLong(bestHour.hour)}. Guard it for focused tasks.` });
  if (d.previous.completed > 0) {
    const change = Math.round(((d.totals.completed - d.previous.completed) / d.previous.completed) * 100);
    if (change >= 10) out.push({ tone: "good", text: `You completed ${change}% more tasks than the previous ${d.range.days} days.` });
    else if (change <= -10) out.push({ tone: "warn", text: `Completions are down ${Math.abs(change)}% on the previous ${d.range.days} days. Try fewer, smaller tasks per day.` });
  }
  if (d.totals.overdue >= 5) out.push({ tone: "warn", text: `${d.totals.overdue} tasks are overdue. Reschedule or drop the ones that no longer matter.` });
  if (d.totals.completed > 0 && d.totals.onTimeRate < 0.6) out.push({ tone: "warn", text: `Only ${pct(d.totals.onTimeRate)} of dated tasks finish on time. Add buffer to your due dates.` });
  const highOpen = d.byPriority.find((p) => p.priority === "high")?.open ?? 0;
  if (highOpen > 0) out.push({ tone: "tip", text: `${plural(highOpen, "high-priority task")} still open. Start tomorrow with one of them.` });
  if (d.streak.current >= 3) out.push({ tone: "good", text: `${d.streak.current}-day streak. Keep it going with one small win today.` });
  if (!out.length) out.push({ tone: "tip", text: "Complete a few tasks and Taskito will start spotting your patterns." });
  return out.slice(0, 5);
}

function Kpi({ icon: Icon, label, value, children }: { icon: typeof Flame; label: string; value: React.ReactNode; children?: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-caption text-muted">
        <Icon className="size-4" aria-hidden /> {label}
      </div>
      <p className="mt-2 font-display text-headline font-semibold leading-none tnum text-ink">{value}</p>
      <div className="mt-2 min-h-4">{children}</div>
    </Card>
  );
}

function Table({ caption, head, rows }: { caption: string; head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="scroll-thin overflow-x-auto">
      <table className="w-full min-w-[22rem] text-body">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-start text-micro font-medium text-muted">
            {head.map((h, i) => (
              <th key={h} scope="col" className={cn("px-5 py-2 font-medium", i === 0 ? "text-start" : "text-end")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={cn("px-5 py-2.5", j === 0 ? "text-start text-ink" : "text-end tnum text-ink-2")}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const { data: d, isLoading, isError, refetch, isFetching } = useInsights(days);
  const { openTask } = useTaskDialog();

  const insights = useMemo(() => (d ? buildInsights(d) : []), [d]);

  if (isError) {
    return (
      <Card className="p-6" role="alert">
        <p className="text-body text-danger-ink">Couldn&apos;t load analytics. <button className="font-medium underline" onClick={() => refetch()}>Try again</button></p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Understand how you work, then work a little better."
        actions={
          <Segmented
            label="Date range"
            value={days}
            onChange={setDays}
            options={[{ value: 7, label: "7 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" }]}
          />
        }
      />

      {isLoading || !d ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-card" />)}</div>
          <Skeleton className="h-80 rounded-card" />
        </div>
      ) : (
        <div className={cn("space-y-6 transition-opacity duration-200", isFetching && "opacity-70")}>
          <section aria-label="Key numbers" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi icon={CheckCircle2} label="Completed" value={d.totals.completed}><Delta current={d.totals.completed} previous={d.previous.completed} /></Kpi>
            <Kpi icon={ListPlus} label="Created" value={d.totals.created}><Delta current={d.totals.created} previous={d.previous.created} /></Kpi>
            <Kpi icon={Target} label="Completion rate" value={pct(d.totals.completionRate)}>
              <p className="text-micro text-muted">{d.totals.open} still open</p>
            </Kpi>
            <Kpi icon={Clock3} label="Finished on time" value={pct(d.totals.onTimeRate)}>
              <p className="text-micro text-muted">of tasks with a due date</p>
            </Kpi>
          </section>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Created vs completed"
                description={`Every day over the last ${d.range.days} days.`}
                action={
                  <Legend items={[{ label: "Completed", color: "var(--c1)" }, { label: "Created", color: "var(--c3)" }]} />
                }
              />
              <CardBody>
                <AreaChart
                  points={d.daily.map((p) => ({ label: p.date, values: [p.completed, p.created] }))}
                  series={[{ name: "Completed", color: "var(--c1)" }, { name: "Created", color: "var(--c3)" }]}
                  ariaLabel={`Line chart of tasks completed and created per day over ${d.range.days} days. ${d.totals.completed} completed, ${d.totals.created} created.`}
                  formatX={(l) => new Date(`${l}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Productivity score" description="Completion, punctuality and streak." />
              <CardBody className="flex flex-col items-center gap-5">
                <Ring value={d.score / 100} size={148} stroke={12} label={`Productivity score ${d.score} out of 100`}>
                  <span className="font-display text-display font-semibold leading-none tnum text-ink">{d.score}</span>
                  <span className="text-micro text-muted">out of 100</span>
                </Ring>
                <dl className="grid w-full grid-cols-2 gap-3 text-center">
                  <div className="rounded-control bg-surface-2 p-3">
                    <dt className="flex items-center justify-center gap-1 text-micro text-muted"><Flame className="size-3.5" aria-hidden /> Streak</dt>
                    <dd className="font-display text-title font-semibold tnum">{plural(d.streak.current, "day")}</dd>
                  </div>
                  <div className="rounded-control bg-surface-2 p-3">
                    <dt className="flex items-center justify-center gap-1 text-micro text-muted"><Timer className="size-3.5" aria-hidden /> Avg. to finish</dt>
                    <dd className="font-display text-title font-semibold tnum">{hours(d.totals.avgCompletionHours)}</dd>
                  </div>
                </dl>
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader title="What to try next" description="Based on your last few weeks." action={<Lightbulb className="size-4 text-warning-ink" aria-hidden />} />
            <CardBody className="pt-3">
              <ul className="grid gap-2 md:grid-cols-2">
                {insights.map((i) => (
                  <li
                    key={i.text}
                    className={cn(
                      "rounded-control border-s-[3px] bg-surface-2/60 px-4 py-2.5 text-body text-ink-2",
                      i.tone === "good" ? "border-success" : i.tone === "warn" ? "border-warning" : "border-accent",
                    )}
                  >
                    {i.text}
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader title="Open tasks by priority" />
              <CardBody className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
                <Donut
                  slices={d.byPriority.map((p) => ({ label: priorityLabel(p.priority), value: p.open, color: PRIORITY_COLOR[p.priority] }))}
                  centerValue={String(d.totals.open)}
                  centerLabel="open"
                />
                <div className="w-full min-w-0 flex-1">
                  <Legend items={d.byPriority.map((p) => ({ label: priorityLabel(p.priority), color: PRIORITY_COLOR[p.priority], value: p.open }))} />
                </div>
              </CardBody>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader title="Daily completions" description="Darker means more tasks finished." />
              <CardBody>
                <DayHeatmap
                  cells={d.daily.map((x) => ({ date: x.date, value: x.completed }))}
                  ariaLabel={`Heatmap of completions per day over ${d.range.days} days`}
                />
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Best day of the week" description="Completions by weekday." />
              <CardBody>
                <BarChart
                  data={d.byWeekday.map((w) => ({ label: WEEKDAYS[w.weekday], value: w.completed }))}
                  highlight={d.byWeekday.reduce((best, w, i, a) => (w.completed > a[best].completed ? i : best), 0)}
                  ariaLabel="Bar chart of tasks completed per weekday"
                />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Most productive hours" description="When you tend to finish things." />
              <CardBody>
                <BarChart
                  data={d.byHour.map((h) => ({ label: hourLabel(h.hour), value: h.completed, title: hourLong(h.hour) }))}
                  color="var(--c2)"
                  highlight={d.byHour.reduce((best, h, i, a) => (h.completed > a[best].completed ? i : best), 0)}
                  ariaLabel="Bar chart of tasks completed per hour of the day"
                />
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="By tag" description="Where your effort goes." />
              <CardBody className="space-y-4">
                {d.byTag.length === 0 ? (
                  <Empty icon={<Target />} title="No tagged tasks" body="Add tags to tasks to see where your time goes." className="py-6" />
                ) : (
                  d.byTag.map((t) => (
                    <MeterRow
                      key={t.tagId}
                      dot
                      label={t.name}
                      color={t.color}
                      value={t.completed}
                      max={Math.max(...d.byTag.map((x) => x.open + x.completed))}
                      right={`${t.completed} done · ${t.open} open`}
                    />
                  ))
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Priority breakdown" description="Completed versus still open." />
              <div className="mt-2">
                <Table
                  caption="Tasks by priority"
                  head={["Priority", "Open", "Done", "Done %"]}
                  rows={d.byPriority.map((p) => [
                    <PriorityPill key="p" priority={p.priority} />,
                    p.open,
                    p.completed,
                    p.open + p.completed ? pct(p.completed / (p.open + p.completed)) : "–",
                  ])}
                />
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Workspaces" description="Open and completed in each." />
              <div className="mt-2">
                <Table
                  caption="Tasks by workspace"
                  head={["Workspace", "Open", "Done"]}
                  rows={d.workspaces.map((w) => [w.name, w.open, w.completed])}
                />
              </div>
            </Card>

            <Card>
              <CardHeader title="Most overdue" description="Clear these first." action={<Link href="/tasks?view=overdue" className="text-caption font-medium text-accent-ink hover:underline">See all</Link>} />
              {d.topOverdue.length === 0 ? (
                <Empty icon={<CheckCircle2 />} title="Nothing overdue" body="Nice. Keep dates realistic and it stays that way." className="py-8" />
              ) : (
                <ul className="mt-2 divide-y divide-line">
                  {d.topOverdue.map((t) => (
                    <li key={t.id}>
                      <button onClick={() => openTask(t.id)} className="flex w-full items-center gap-3 px-5 py-2.5 text-start hover:bg-surface-2">
                        <span className="min-w-0 flex-1 truncate text-body text-ink">{t.title}</span>
                        <PriorityPill priority={t.priority} />
                        <span className="w-20 text-end text-caption tnum text-danger-ink">{formatDue(t.dueDate)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
