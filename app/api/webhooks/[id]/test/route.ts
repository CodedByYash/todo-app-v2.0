import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { prisma } from "@/lib/prisma/prisma";
import { notFound, rejectTokenAuth, serverError, unauthorized } from "@/lib/api";
import { deliverWebhook } from "@/lib/webhooks";

type Params = { params: Promise<{ id: string }> };

/** POST /api/webhooks/[id]/test — sends a signed `ping` and reports the result. */
export async function POST(_request: Request, { params }: Params) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();
    const denied = rejectTokenAuth(user);
    if (denied) return denied;

    const { id } = await params;
    const hook = await prisma.webhook.findFirst({
      where: { id, userId: user.id },
      select: { id: true, url: true, secret: true },
    });
    if (!hook) return notFound("Webhook not found");

    const now = new Date().toISOString();
    const sample = {
      id: "00000000-0000-4000-8000-000000000000",
      title: "Sample task from Taskito",
      description: null,
      completed: false,
      completedAt: null,
      priority: "no_priority",
      dueDate: null,
      createdAt: now,
      updatedAt: now,
      workspaceId: "00000000-0000-4000-8000-000000000001",
      tags: [],
    };
    const { status, ok, error } = await deliverWebhook(hook, "ping", sample);
    return NextResponse.json({ status, ok, ...(error && { error }) });
  } catch (error) {
    return serverError("TEST_WEBHOOK", error);
  }
}
