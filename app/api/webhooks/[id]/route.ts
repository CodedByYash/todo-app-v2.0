import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { prisma } from "@/lib/prisma/prisma";
import { updateWebhookSchema } from "@/lib/schema/schema";
import {
  badRequest,
  notFound,
  readJson,
  rejectTokenAuth,
  serverError,
  unauthorized,
} from "@/lib/api";
import { validateWebhookUrl } from "@/lib/webhooks";
import { webhookSelect } from "@/lib/webhook-select";

type Params = { params: Promise<{ id: string }> };

/** PATCH /api/webhooks/[id] {url?, events?, active?} */
export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();
    const denied = rejectTokenAuth(user);
    if (denied) return denied;

    const { id } = await params;
    const parsed = updateWebhookSchema.safeParse(await readJson(request));
    if (!parsed.success) return badRequest(parsed.error);

    const existing = await prisma.webhook.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) return notFound("Webhook not found");

    if (parsed.data.url !== undefined) {
      const urlError = await validateWebhookUrl(parsed.data.url);
      if (urlError) return badRequest(urlError);
    }

    const updated = await prisma.webhook.update({
      where: { id },
      data: parsed.data,
      select: webhookSelect,
    });
    return NextResponse.json(updated);
  } catch (error) {
    return serverError("UPDATE_WEBHOOK", error);
  }
}

/** DELETE /api/webhooks/[id] */
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();
    const denied = rejectTokenAuth(user);
    if (denied) return denied;

    const { id } = await params;
    const result = await prisma.webhook.deleteMany({ where: { id, userId: user.id } });
    if (result.count === 0) return notFound("Webhook not found");
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("DELETE_WEBHOOK", error);
  }
}
