import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma/prisma";
import {
  addDays,
  computeStreak,
  dayKey,
  localHour,
  localWeekday,
  startOfDay,
} from "@/lib/dates";
import { accessibleWorkspaceWhere } from "@/lib/workspaces";

const PRIORITIES = ["no_priority", "low", "medium", "high"] as const;

/** Prisma filter for the user's own tasks in one or all accessible workspaces. */
export const scopeWhere = (
  userId: string,
  workspaceId?: string,
): Prisma.TaskWhereInput => ({
  userId,
  ...(workspaceId
    ? { workspaceId }
    : { workspace: accessibleWorkspaceWhere(userId) }),
});

/** Days (local keys) on which the user completed at least one task. */
export async function completionDayKeys(
  userId: string,
  workspaceId: string | undefined,
  tz: number,
  now: Date,
) {
  const rows = await prisma.task.findMany({
    where: {
      ...scopeWhere(userId, workspaceId),
      completedAt: { gte: addDays(now, -800) },
    },
    select: { completedAt: true },
  });
  return new Set(rows.flatMap((r) => (r.completedAt ? [dayKey(r.completedAt, tz)] : [])));
}

export async function getStreak(
  userId: string,
  workspaceId: string | undefined,
  tz: number,
  now = new Date(),
) {
  return computeStreak(await completionDayKeys(userId, workspaceId, tz, now), now, tz);
}

export const scoreOf = (
  completionRate: number,
  onTimeRate: number,
  currentStreak: number,
) =>
  Math.round(
    100 *
      (0.5 * completionRate +
        0.3 * onTimeRate +
        0.2 * Math.min(1, currentStreak / 7)),
  );

export async function computeInsights(opts: {
  userId: string;
  workspaceId?: string;
  days: number;
  tz: number;
  now?: Date;
}) {
  const { userId, workspaceId, days, tz } = opts;
  const now = opts.now ?? new Date();
  const todayStart = startOfDay(now, tz);
  const from = addDays(todayStart, -(days - 1));
  const to = addDays(todayStart, 1);
  const prevFrom = addDays(from, -days);
  const scope = scopeWhere(userId, workspaceId);

  const [open, doneInRange, createdDates, prevCompleted, workspaces, streak] =
    await Promise.all([
      prisma.task.findMany({
        where: { ...scope, completed: false },
        select: {
          id: true,
          title: true,
          priority: true,
          dueDate: true,
          workspaceId: true,
          tags: { select: { id: true } },
        },
      }),
      prisma.task.findMany({
        where: { ...scope, completedAt: { gte: from, lt: to } },
        select: {
          createdAt: true,
          completedAt: true,
          dueDate: true,
          priority: true,
          workspaceId: true,
          tags: { select: { id: true } },
        },
      }),
      prisma.task.findMany({
        where: { ...scope, createdAt: { gte: prevFrom, lt: to } },
        select: { createdAt: true },
      }),
      prisma.task.count({
        where: { ...scope, completedAt: { gte: prevFrom, lt: from } },
      }),
      prisma.workspace.findMany({
        where: {
          ...accessibleWorkspaceWhere(userId),
          ...(workspaceId && { id: workspaceId }),
        },
        select: { id: true, workspacename: true },
        orderBy: { createdAt: "asc" },
      }),
      getStreak(userId, workspaceId, tz, now),
    ]);

  // Daily series, zero-filled -------------------------------------------------
  const daily = Array.from({ length: days }, (_, i) => ({
    date: dayKey(addDays(from, i), tz),
    created: 0,
    completed: 0,
  }));
  const dailyIndex = new Map(daily.map((d, i) => [d.date, i]));

  let created = 0;
  let previousCreated = 0;
  for (const { createdAt } of createdDates) {
    if (createdAt >= from) {
      created++;
      const i = dailyIndex.get(dayKey(createdAt, tz));
      if (i !== undefined) daily[i].created++;
    } else {
      previousCreated++;
    }
  }

  // Completed-in-range breakdowns ---------------------------------------------
  const byWeekday = Array.from({ length: 7 }, (_, weekday) => ({ weekday, completed: 0 }));
  const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, completed: 0 }));
  const completedByPriority = new Map<string, number>();
  const completedByTag = new Map<string, number>();
  const completedByWorkspace = new Map<string, number>();

  let withDue = 0;
  let onTime = 0;
  let totalHours = 0;
  for (const t of doneInRange) {
    const at = t.completedAt!;
    const i = dailyIndex.get(dayKey(at, tz));
    if (i !== undefined) daily[i].completed++;
    byWeekday[localWeekday(at, tz)].completed++;
    byHour[localHour(at, tz)].completed++;
    completedByPriority.set(t.priority, (completedByPriority.get(t.priority) ?? 0) + 1);
    completedByWorkspace.set(t.workspaceId, (completedByWorkspace.get(t.workspaceId) ?? 0) + 1);
    for (const g of t.tags) completedByTag.set(g.id, (completedByTag.get(g.id) ?? 0) + 1);
    totalHours += Math.max(0, at.getTime() - t.createdAt.getTime()) / 3_600_000;
    if (t.dueDate) {
      withDue++;
      // "Done by it": completed on or before the due day (client's timezone).
      if (dayKey(at, tz) <= dayKey(t.dueDate, tz)) onTime++;
    }
  }
  const completed = doneInRange.length;

  // Open breakdowns -----------------------------------------------------------
  const openByPriority = new Map<string, number>();
  const openByTag = new Map<string, number>();
  const openByWorkspace = new Map<string, number>();
  for (const t of open) {
    openByPriority.set(t.priority, (openByPriority.get(t.priority) ?? 0) + 1);
    openByWorkspace.set(t.workspaceId, (openByWorkspace.get(t.workspaceId) ?? 0) + 1);
    for (const g of t.tags) openByTag.set(g.id, (openByTag.get(g.id) ?? 0) + 1);
  }

  const tagIds = new Set([...openByTag.keys(), ...completedByTag.keys()]);
  const tagRows = tagIds.size
    ? await prisma.tag.findMany({
        where: { id: { in: [...tagIds] } },
        select: { id: true, name: true, color: true },
      })
    : [];
  const byTag = tagRows
    .map((g) => ({
      tagId: g.id,
      name: g.name,
      color: g.color,
      open: openByTag.get(g.id) ?? 0,
      completed: completedByTag.get(g.id) ?? 0,
    }))
    .sort((a, b) => b.open + b.completed - (a.open + a.completed) || a.name.localeCompare(b.name))
    .slice(0, 8);

  // Totals --------------------------------------------------------------------
  const overdueTasks = open
    .filter((t) => t.dueDate && t.dueDate < todayStart)
    .sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime());
  const completionRate = completed + open.length > 0 ? completed / (completed + open.length) : 0;
  const onTimeRate = withDue > 0 ? onTime / withDue : 0;

  return {
    range: { from: from.toISOString(), to: to.toISOString(), days },
    totals: {
      created,
      completed,
      open: open.length,
      overdue: overdueTasks.length,
      completionRate,
      onTimeRate,
      avgCompletionHours: completed ? Math.round((totalHours / completed) * 10) / 10 : 0,
    },
    previous: { created: previousCreated, completed: prevCompleted },
    daily,
    byPriority: PRIORITIES.map((priority) => ({
      priority,
      open: openByPriority.get(priority) ?? 0,
      completed: completedByPriority.get(priority) ?? 0,
    })),
    byTag,
    byWeekday,
    byHour,
    streak,
    workspaces: workspaces.map((w) => ({
      id: w.id,
      name: w.workspacename,
      open: openByWorkspace.get(w.id) ?? 0,
      completed: completedByWorkspace.get(w.id) ?? 0,
    })),
    score: scoreOf(completionRate, onTimeRate, streak.current),
    topOverdue: overdueTasks.slice(0, 5).map((t) => ({
      id: t.id,
      title: t.title,
      dueDate: t.dueDate!.toISOString(),
      priority: t.priority,
    })),
  };
}
