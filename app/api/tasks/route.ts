import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma/prisma";
import getUser from "@/lib/getUser";
import { tasksSchema } from "@/lib/schema/schema";
import { canAccessWorkspace, tagsBelongToWorkspace } from "@/lib/auth-guards";
import {
  badRequest,
  forbidden,
  readJson,
  serverError,
  unauthorized,
} from "@/lib/api";
import { accessibleWorkspaceWhere } from "@/lib/workspaces";
import { fireTaskEvent, logActivity, taskSelect, toTaskShape } from "@/lib/tasks";
import { z } from "zod";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date");

const tasksQuerySchema = z.object({
  workspaceId: z.uuid().optional(),
  status: z.enum(["open", "completed", "all"]).default("open"),
  from: isoDate.optional(),
  to: isoDate.optional(),
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).default(500),
});

/** GET /api/tasks — the signed-in user's tasks (open by default). */
export async function GET(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const raw = Object.fromEntries(
      ["workspaceId", "status", "from", "to", "q", "limit"].flatMap((k) => {
        const v = searchParams.get(k);
        return v === null || v === "" ? [] : [[k, v]];
      }),
    );
    const query = tasksQuerySchema.safeParse(raw);
    if (!query.success) return badRequest(query.error);
    const { workspaceId, status, from, to, q } = query.data;
    const limit = Math.min(query.data.limit, 1000);

    if (workspaceId && !(await canAccessWorkspace(user.id, workspaceId))) {
      return forbidden("Invalid or inaccessible workspace");
    }

    const ranged = Boolean(from || to);
    const tasks = await prisma.task.findMany({
      where: {
        userId: user.id,
        ...(status !== "all" && { completed: status === "completed" }),
        ...(ranged && {
          dueDate: {
            ...(from && { gte: new Date(from) }),
            ...(to && { lt: new Date(to) }),
          },
        }),
        ...(q && {
          OR: [
            { title: { contains: q, mode: "insensitive" as const } },
            { description: { contains: q, mode: "insensitive" as const } },
          ],
        }),
        ...(workspaceId
          ? { workspaceId }
          : { workspace: accessibleWorkspaceWhere(user.id) }),
      },
      orderBy: ranged
        ? [{ dueDate: "asc" }, { createdAt: "desc" }]
        : { createdAt: "desc" },
      take: limit,
      select: taskSelect,
    });

    return NextResponse.json(tasks);
  } catch (error) {
    return serverError("GET_TASKS", error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const parsed = tasksSchema.safeParse(await readJson(request));
    if (!parsed.success) return badRequest(parsed.error);

    const { title, description, completed, priority, dueDate, workspaceId, tagIds } =
      parsed.data;

    if (!(await canAccessWorkspace(user.id, workspaceId))) {
      return forbidden("Invalid or inaccessible workspace");
    }
    if (!(await tagsBelongToWorkspace(tagIds, workspaceId))) {
      return badRequest("One or more tags do not belong to this workspace");
    }

    const task = await prisma.task.create({
      data: {
        title,
        description: description ?? null,
        completed,
        completedAt: completed ? new Date() : null,
        priority,
        dueDate: dueDate ? new Date(dueDate) : null,
        userId: user.id,
        workspaceId,
        tags: { connect: [...new Set(tagIds ?? [])].map((id) => ({ id })) },
      },
      select: taskSelect,
    });

    await logActivity(user.id, task.id, `created "${task.title}"`);
    fireTaskEvent(user.id, "task.created", toTaskShape(task));

    return NextResponse.json(task, { status: 201 });
  } catch (error) {
    return serverError("CREATE_TASK", error);
  }
}
