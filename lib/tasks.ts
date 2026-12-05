import { prisma } from "@/lib/prisma/prisma";
import { dispatchWebhooks, type WebhookEvent } from "@/lib/webhooks";

/** The Task list shape from the API contract. */
export const taskSelect = {
  id: true,
  title: true,
  description: true,
  completed: true,
  completedAt: true,
  priority: true,
  dueDate: true,
  createdAt: true,
  updatedAt: true,
  workspaceId: true,
  tags: { select: { id: true, name: true, color: true } },
} as const;

/** Records a row in the task activity feed; never fails the caller. */
export async function logActivity(
  userId: string,
  taskId: string | null,
  action: string,
) {
  try {
    await prisma.activityLog.create({
      data: { userId, taskId, action: action.slice(0, 500) },
    });
  } catch (error) {
    console.error("[activity]", error);
  }
}

export const fireTaskEvent = (
  userId: string,
  event: WebhookEvent,
  task: unknown,
) => dispatchWebhooks(userId, event, task);

type TaskLike = {
  id: string;
  title: string;
  description: string | null;
  completed: boolean;
  completedAt: Date | null;
  priority: string;
  dueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  workspaceId: string;
  tags: { id: string; name: string; color: string }[];
};

/** Picks exactly the contract's Task fields from a (possibly larger) row. */
export const toTaskShape = (t: TaskLike) => ({
  id: t.id,
  title: t.title,
  description: t.description,
  completed: t.completed,
  completedAt: t.completedAt,
  priority: t.priority,
  dueDate: t.dueDate,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
  workspaceId: t.workspaceId,
  tags: t.tags.map((g) => ({ id: g.id, name: g.name, color: g.color })),
});
