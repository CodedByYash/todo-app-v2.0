import { prisma } from "@/lib/prisma/prisma";
import { buildCalendar } from "@/lib/ics";
import { accessibleWorkspaceWhere } from "@/lib/workspaces";
import { DAY_MS } from "@/lib/dates";
import { notFound, serverError } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

/**
 * GET /api/calendar/feed/[token] — PUBLIC (the token is the credential).
 * Only the token owner's open tasks and incomplete reminders are exposed.
 */
export async function GET(_request: Request, { params }: Params) {
  try {
    // Accept an optional ".ics" suffix some calendar apps like to see.
    const token = (await params).token.replace(/\.ics$/i, "");
    if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) return notFound("Not found");

    const prefs = await prisma.userPreference.findUnique({
      where: { calendarToken: token },
      select: { userId: true },
    });
    if (!prefs) return notFound("Not found");

    const now = Date.now();
    const [tasks, reminders] = await Promise.all([
      prisma.task.findMany({
        where: {
          userId: prefs.userId,
          completed: false,
          dueDate: {
            gte: new Date(now - 30 * DAY_MS),
            lte: new Date(now + 365 * DAY_MS),
          },
          workspace: accessibleWorkspaceWhere(prefs.userId),
        },
        orderBy: { dueDate: "asc" },
        take: 2000,
        select: {
          id: true,
          title: true,
          description: true,
          priority: true,
          dueDate: true,
          updatedAt: true,
        },
      }),
      prisma.reminder.findMany({
        where: { userId: prefs.userId, completed: false },
        orderBy: { reminderDate: "asc" },
        take: 500,
        select: { id: true, title: true, body: true, reminderDate: true, updatedAt: true },
      }),
    ]);

    const body = buildCalendar(
      tasks.flatMap((t) => (t.dueDate ? [{ ...t, dueDate: t.dueDate }] : [])),
      reminders,
    );
    return new Response(body, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    return serverError("CALENDAR_FEED", error);
  }
}
