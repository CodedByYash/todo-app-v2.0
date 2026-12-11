import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { prisma } from "@/lib/prisma/prisma";
import { canAccessWorkspace } from "@/lib/auth-guards";
import { badRequest, forbidden, publicUserSelect, serverError, unauthorized } from "@/lib/api";
import { addDays, dayKey, localWeekday, parseTzOffset, startOfDay } from "@/lib/dates";
import { computeInsights, scopeWhere } from "@/lib/insights";
import { taskSelect } from "@/lib/tasks";
import { accessibleWorkspaceWhere } from "@/lib/workspaces";
import { z } from "zod";

const querySchema = z.object({ workspaceId: z.uuid().optional() });

/** GET /api/overview?workspaceId&tzOffset — everything the dashboard shows. */
export async function GET(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const query = querySchema.safeParse({
      workspaceId: searchParams.get("workspaceId") ?? undefined,
    });
    if (!query.success) return badRequest("Invalid workspace id");
    const tz = parseTzOffset(searchParams.get("tzOffset"));
    if (tz === null) return badRequest("Invalid tzOffset");

    const { workspaceId } = query.data;
    if (workspaceId && !(await canAccessWorkspace(user.id, workspaceId))) {
      return forbidden("Invalid or inaccessible workspace");
    }

    const now = new Date();
    const todayStart = startOfDay(now, tz);
    const tomorrowStart = addDays(todayStart, 1);
    const weekAhead = addDays(todayStart, 8);
    // Monday of the client's current week.
    const sinceMonday = (localWeekday(now, tz) + 6) % 7;
    const weekStart = addDays(todayStart, -sinceMonday);
    const weekEnd = addDays(weekStart, 7);

    const scope = scopeWhere(user.id, workspaceId);
    const wsWhere = workspaceId
      ? { id: workspaceId }
      : accessibleWorkspaceWhere(user.id);

    const [
      todayTasks,
      todayTotal,
      todayDone,
      overdue,
      upcoming,
      noDate,
      weekTasks,
      reminders,
      activity,
      memberRows,
      teamOpen,
      insights,
    ] = await Promise.all([
      prisma.task.findMany({
        where: { ...scope, dueDate: { gte: todayStart, lt: tomorrowStart } },
        orderBy: [{ completed: "asc" }, { dueDate: "asc" }],
        take: 20,
        select: taskSelect,
      }),
      prisma.task.count({ where: { ...scope, dueDate: { gte: todayStart, lt: tomorrowStart } } }),
      prisma.task.count({
        where: { ...scope, completed: true, dueDate: { gte: todayStart, lt: tomorrowStart } },
      }),
      prisma.task.findMany({
        where: { ...scope, completed: false, dueDate: { lt: todayStart } },
        orderBy: { dueDate: "asc" },
        take: 20,
        select: taskSelect,
      }),
      prisma.task.findMany({
        where: { ...scope, completed: false, dueDate: { gte: tomorrowStart, lt: weekAhead } },
        orderBy: { dueDate: "asc" },
        take: 20,
        select: taskSelect,
      }),
      prisma.task.count({ where: { ...scope, completed: false, dueDate: null } }),
      prisma.task.findMany({
        where: { ...scope, dueDate: { gte: weekStart, lt: weekEnd } },
        select: { dueDate: true, completed: true },
      }),
      prisma.reminder.findMany({
        where: {
          userId: user.id,
          completed: false,
          ...(workspaceId && { workspaceId }),
        },
        orderBy: { reminderDate: "asc" },
        take: 5,
        select: { id: true, title: true, body: true, reminderDate: true, completed: true },
      }),
      prisma.activityLog.findMany({
        where: { tasks: { workspace: wsWhere } },
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          id: true,
          action: true,
          createdAt: true,
          user: { select: { id: publicUserSelect.id, name: publicUserSelect.name, email: publicUserSelect.email } },
          tasks: { select: { id: true, title: true } },
        },
      }),
      prisma.workspaceMember.findMany({
        where: { workspace: wsWhere },
        select: { userId: true },
        distinct: ["userId"],
      }),
      prisma.task.count({ where: { completed: false, workspace: wsWhere } }),
      computeInsights({ userId: user.id, workspaceId, days: 30, tz, now }),
    ]);

    const week = Array.from({ length: 7 }, (_, i) => ({
      date: dayKey(addDays(weekStart, i), tz),
      total: 0,
      completed: 0,
    }));
    for (const t of weekTasks) {
      const day = week.find((d) => d.date === dayKey(t.dueDate!, tz));
      if (!day) continue;
      day.total++;
      if (t.completed) day.completed++;
    }

    return NextResponse.json({
      today: { total: todayTotal, completed: todayDone, tasks: todayTasks },
      overdue,
      upcoming,
      noDate,
      week,
      streak: insights.streak,
      score: insights.score,
      reminders,
      activity: activity.map(({ tasks, ...a }) => ({ ...a, task: tasks })),
      team: { members: memberRows.length, openTasks: teamOpen },
    });
  } catch (error) {
    return serverError("GET_OVERVIEW", error);
  }
}
