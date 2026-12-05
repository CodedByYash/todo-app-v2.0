import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import {
  canAccessWorkspace,
  getTaskWithAccess,
  tagsBelongToWorkspace,
} from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma/prisma";
import { notify } from "@/lib/notify";
import { fireTaskEvent, logActivity, taskSelect, toTaskShape } from "@/lib/tasks";
import { taskUpdateSchema } from "@/lib/schema/schema";
import {
  badRequest,
  forbidden,
  notFound,
  readJson,
  serverError,
  unauthorized,
} from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const { id } = await params;
    const task = await getTaskWithAccess(user.id, id);
    if (!task) return notFound("Task not found");

    return NextResponse.json(toTaskShape(task));
  } catch (error) {
    return serverError("GET_TASK", error);
  }
}

export async function PUT(request: Request, { params }: Params) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const { id } = await params;
    const task = await getTaskWithAccess(user.id, id);
    if (!task) return notFound("Task not found or unauthorized");

    const parsed = taskUpdateSchema.safeParse(await readJson(request));
    if (!parsed.success) return badRequest(parsed.error);
    const {
      title,
      description,
      priority,
      dueDate,
      workspaceId,
      tagIds,
      completed,
    } = parsed.data;

    // Moving a task requires access to the destination workspace.
    if (
      workspaceId !== undefined &&
      workspaceId !== task.workspaceId &&
      !(await canAccessWorkspace(user.id, workspaceId))
    ) {
      return forbidden("Invalid or inaccessible workspace");
    }

    const targetWorkspaceId = workspaceId ?? task.workspaceId;
    if (tagIds !== undefined) {
      if (!(await tagsBelongToWorkspace(tagIds, targetWorkspaceId))) {
        return badRequest("One or more tags do not belong to this workspace");
      }
    }

    const justCompleted = completed === true && !task.completed;
    const reopened = completed === false && task.completed;

    const updated = await prisma.task.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(priority !== undefined && { priority }),
        ...(completed !== undefined && { completed }),
        ...(justCompleted && { completedAt: new Date() }),
        ...(reopened && { completedAt: null }),
        ...(dueDate !== undefined && {
          dueDate: dueDate ? new Date(dueDate) : null,
        }),
        ...(workspaceId !== undefined && { workspaceId }),
        ...(tagIds !== undefined && {
          tags: { set: [...new Set(tagIds)].map((tagId) => ({ id: tagId })) },
        }),
      },
      select: taskSelect,
    });

    const label = justCompleted ? "completed" : reopened ? "reopened" : "updated";
    await logActivity(user.id, id, `${label} "${updated.title}"`);
    const payload = toTaskShape(updated);
    fireTaskEvent(user.id, "task.updated", payload);
    if (justCompleted) {
      fireTaskEvent(user.id, "task.completed", payload);
      // Tell the creator when a teammate finishes their task.
      if (task.userId !== user.id) {
        await notify({
          userId: task.userId,
          kind: "task",
          title: "Task completed",
          body: `${user.name ?? "A teammate"} completed "${updated.title}".`,
          href: `/tasks/${id}`,
        });
      }
    }

    return NextResponse.json(updated);
  } catch (error) {
    return serverError("UPDATE_TASK", error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const { id } = await params;
    const task = await getTaskWithAccess(user.id, id);
    if (!task) return notFound("Task not found or unauthorized");

    // Only the creator or the workspace owner may delete a task.
    if (task.userId !== user.id && task.workspace.ownerId !== user.id) {
      return forbidden("Only the task creator or workspace owner can delete it");
    }

    const snapshot = toTaskShape(task);
    await prisma.task.delete({ where: { id } });
    await logActivity(user.id, null, `deleted "${task.title}"`);
    fireTaskEvent(user.id, "task.deleted", snapshot);
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("DELETE_TASK", error);
  }
}
