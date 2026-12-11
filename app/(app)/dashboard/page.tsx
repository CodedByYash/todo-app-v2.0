"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  AlertTriangle,
  ArrowRight,
  AlarmClock,
  BarChart3,
  Bell,
  CalendarCheck,
  Flame,
  Gauge,
  ListChecks,
  Users,
} from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar } from "@/components/ui/avatar";
import { Ring, Sparkline } from "@/components/charts/charts";
import { KindIcon } from "@/components/notifications/kind";
import { QuickAdd } from "@/components/dashboard/QuickAdd";
import { FocusTimer } from "@/components/dashboard/FocusTimer";
import { WeekStrip } from "@/components/dashboard/WeekStrip";
import { TaskList } from "@/components/tasks/TaskRow";
import { useTaskDialog } from "@/components/tasks/TaskDialog";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useInsights, useNotifications, useOverview } from "@/lib/hooks/queries";
import { diffDays, formatDue, formatTime, greeting, plural, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Task } from "@/lib/types";

function Stat({
  icon: Icon,
  label,
  value,
  hint,
  tone = "neutral",
  children,
}: {
  icon: typeof Flame;
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: "neutral" | "danger" | "success" | "accent";
  children?: React.ReactNode;
}) {
  const tones = {
    neutral: "bg-surface-2 text-ink-2",
    danger: "bg-danger-soft text-danger-ink",
    success: "bg-success-soft text-success-ink",
    accent: "bg-accent-soft text-accent-ink",
  } as const;
  return (
    <Card className="flex items-center gap-4 p-4">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-control", tones[tone])}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-caption text-muted">{label}</p>
        <p className="font-display text-headline font-semibold leading-tight tnum text-ink">{value}</p>
        {hint && <p className="truncate text-micro text-muted">{hint}</p>}
      </div>
      {children}
    </Card>
  );
}

function groupByDay(tasks: Task[]) {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    const key = formatDue(t.dueDate);
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  return [...groups.entries()];
}

export default function DashboardPage() {
  const { data: session } = useSession();
  const { workspaces, selectedWorkspace } = useWorkspace();
  const { openNew } = useTaskDialog();
  const overview = useOverview();
  const weekInsights = useInsights(7);
  const notifications = useNotifications();

  const workspace = workspaces.find((w) => w.id === selectedWorkspace);
  const firstName = session?.user?.name?.split(" ")[0];
  const o = overview.data;
  const unread = notifications.data?.filter((n) => !n.read) ?? [];

  const todayPct = o && o.today.total ? o.today.completed / o.today.total : 0;
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-caption text-muted" suppressHydrationWarning>{dateLabel}</p>
          <h1 className="text-headline font-semibold text-ink" suppressHydrationWarning>
            {greeting()}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-1 text-body text-muted">
            {o
              ? o.today.total === 0
                ? "Nothing is due today. A good moment to plan ahead."
                : `${o.today.completed} of ${plural(o.today.total, "task")} done today${o.overdue.length ? `, ${o.overdue.length} overdue` : ""}.`
              : "Loading your day…"}
          </p>
        </div>
        {workspace && (
          <p className="text-caption text-muted">
            in <span className="font-medium text-ink-2">{workspace.workspacename}</span>
          </p>
        )}
      </header>

      {/* summary strip */}
      <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {!o ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[5.5rem] rounded-card" />)
        ) : (
          <>
            <Stat icon={CalendarCheck} label="Done today" value={`${o.today.completed}/${o.today.total}`} tone="accent" hint={o.today.total ? `${Math.round(todayPct * 100)}% complete` : "No tasks due"}>
              <Ring value={todayPct} size={44} stroke={5} label={`${Math.round(todayPct * 100)} percent of today's tasks done`} />
            </Stat>
            <Stat icon={AlertTriangle} label="Overdue" value={o.overdue.length} tone={o.overdue.length ? "danger" : "success"} hint={o.overdue.length ? "Needs attention" : "You're on track"} />
            <Stat icon={Flame} label="Streak" value={plural(o.streak.current, "day")} tone="success" hint={`Longest: ${plural(o.streak.longest, "day")}`} />
            <Stat icon={Gauge} label="Productivity score" value={o.score} tone="accent" hint="Last 30 days">
              {weekInsights.data && (
                <Sparkline values={weekInsights.data.daily.map((d) => d.completed)} label="Completions over the last 7 days" width={72} />
              )}
            </Stat>
          </>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* main column */}
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Today's focus" description="What's due today, in one place." className="pb-0" />
            <CardBody className="space-y-4">
              <QuickAdd />
              <div className="-mx-5 -mb-5 border-t border-line">
                {!o ? (
                  <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>
                ) : (
                  <TaskList
                    tasks={o.today.tasks}
                    showDue={false}
                    empty={<Empty icon={<ListChecks />} title="Clear day" body="Nothing is due today. Add a task above or pull one forward from upcoming." />}
                  />
                )}
              </div>
            </CardBody>
          </Card>

          {o && o.overdue.length > 0 && (
            <Card className="border-danger/30">
              <CardHeader
                title={`Overdue · ${o.overdue.length}`}
                description="Finish, reschedule or drop these."
                action={<Link href="/tasks?view=overdue" className="text-caption font-medium text-accent-ink hover:underline">See all</Link>}
              />
              <div className="mt-3 border-t border-line">
                <TaskList tasks={o.overdue.slice(0, 5)} />
              </div>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Coming up"
              description="The next 7 days."
              action={<Link href="/calendar" className="inline-flex items-center gap-1 text-caption font-medium text-accent-ink hover:underline">Calendar <ArrowRight className="size-3" aria-hidden /></Link>}
            />
            <div className="mt-3 border-t border-line">
              {!o ? (
                <div className="space-y-3 p-5">{[0, 1].map((i) => <Skeleton key={i} className="h-10" />)}</div>
              ) : o.upcoming.length === 0 ? (
                <Empty icon={<CalendarCheck />} title="Nothing scheduled this week" body="Tasks with a due date show up here." />
              ) : (
                groupByDay(o.upcoming).map(([day, tasks]) => (
                  <div key={day}>
                    <p className="bg-surface-2/60 px-4 py-1.5 text-micro font-medium text-muted">{day}</p>
                    <TaskList tasks={tasks} showDue={false} />
                  </div>
                ))
              )}
              {o && o.noDate > 0 && (
                <p className="border-t border-line px-4 py-3 text-caption text-muted">
                  {plural(o.noDate, "more task")} with no due date. <Link href="/tasks?view=nodate" className="font-medium text-accent-ink hover:underline">Plan them</Link>
                </p>
              )}
            </div>
          </Card>
        </div>

        {/* side column */}
        <div className="space-y-6">
          <Card>
            <CardHeader title="This week" description="Planned vs done per day." />
            <CardBody>{o ? <WeekStrip week={o.week} /> : <Skeleton className="h-24" />}</CardBody>
          </Card>

          <Card>
            <CardHeader title="Focus timer" description="25 minutes on, 5 minutes off." />
            <CardBody className="flex justify-center"><FocusTimer /></CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Reminders"
              action={<AlarmClock className="size-4 text-muted" aria-hidden />}
            />
            <CardBody className="pt-3">
              {!o ? (
                <Skeleton className="h-12" />
              ) : o.reminders.length === 0 ? (
                <p className="text-caption text-muted">No upcoming reminders.</p>
              ) : (
                <ul className="space-y-3">
                  {o.reminders.map((r) => {
                    const when = new Date(r.reminderDate);
                    const days = diffDays(when, new Date());
                    return (
                      <li key={r.id} className="flex items-start gap-3">
                        <span className="mt-0.5 flex size-8 shrink-0 flex-col items-center justify-center rounded-control bg-warning-soft text-warning-ink">
                          <AlarmClock className="size-4" aria-hidden />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-body font-medium text-ink">{r.title}</p>
                          <p className={cn("text-micro", days < 0 ? "text-danger-ink" : "text-muted")}>
                            {formatDue(r.reminderDate)} · {formatTime(r.reminderDate)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* a little from every tab */}
      <section aria-label="Across Taskito" className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader title="Recent activity" action={<Users className="size-4 text-muted" aria-hidden />} />
          <CardBody className="pt-3">
            {!o ? (
              <Skeleton className="h-20" />
            ) : o.activity.length === 0 ? (
              <p className="text-caption text-muted">Activity from you and your team appears here.</p>
            ) : (
              <ul className="space-y-3">
                {o.activity.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex items-start gap-3">
                    <Avatar name={a.user.name} email={a.user.email} size="sm" />
                    <p className="min-w-0 text-caption text-ink-2">
                      <span className="font-medium text-ink">{a.user.name?.split(" ")[0] ?? a.user.email}</span>{" "}
                      {a.action}
                      {a.task && <> <span className="font-medium text-ink">{a.task.title}</span></>}
                      <span className="block text-micro text-faint">{timeAgo(a.createdAt)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Team"
            action={<Link href="/team" className="text-caption font-medium text-accent-ink hover:underline">Open</Link>}
          />
          <CardBody className="pt-3">
            {o ? (
              <dl className="grid grid-cols-2 gap-3">
                <div className="rounded-control bg-surface-2 p-3">
                  <dt className="text-micro text-muted">Members</dt>
                  <dd className="font-display text-headline font-semibold tnum">{o.team.members}</dd>
                </div>
                <div className="rounded-control bg-surface-2 p-3">
                  <dt className="text-micro text-muted">Open tasks</dt>
                  <dd className="font-display text-headline font-semibold tnum">{o.team.openTasks}</dd>
                </div>
              </dl>
            ) : (
              <Skeleton className="h-16" />
            )}
            <Link href="/analytics" className="mt-4 flex items-center gap-2 rounded-control border border-line p-3 text-caption text-ink-2 hover:bg-surface-2">
              <BarChart3 className="size-4 text-accent-ink" aria-hidden />
              See what&apos;s driving your score
              <ArrowRight className="ms-auto size-3.5" aria-hidden />
            </Link>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Inbox"
            description={unread.length ? `${unread.length} unread` : "All caught up"}
            action={<Link href="/notifications" className="text-caption font-medium text-accent-ink hover:underline">Open</Link>}
          />
          <CardBody className="pt-3">
            {notifications.isLoading ? (
              <Skeleton className="h-20" />
            ) : (notifications.data ?? []).length === 0 ? (
              <Empty icon={<Bell />} title="No notifications" className="py-4" />
            ) : (
              <ul className="space-y-3">
                {(unread.length ? unread : notifications.data ?? []).slice(0, 3).map((n) => (
                  <li key={n.id} className="flex items-start gap-3">
                    <KindIcon kind={n.kind} />
                    <p className="min-w-0 text-caption">
                      <span className="block truncate font-medium text-ink">{n.title}</span>
                      <span className="line-clamp-1 text-muted">{n.body}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </section>

      {!selectedWorkspace && workspaces.length === 0 && (
        <Card>
          <Empty
            icon={<ListChecks />}
            title="Create your first workspace"
            body="Workspaces keep personal and team tasks apart."
            action={<Link href="/workspace" className="text-body font-medium text-accent-ink hover:underline">Go to workspaces</Link>}
          />
        </Card>
      )}
      <button className="sr-only" onClick={() => openNew()}>New task</button>
    </div>
  );
}
