import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { prisma } from "@/lib/prisma/prisma";
import { createWebhookSchema } from "@/lib/schema/schema";
import {
  badRequest,
  forbidden,
  readJson,
  rejectTokenAuth,
  serverError,
  unauthorized,
} from "@/lib/api";
import { webhookSelect } from "@/lib/webhook-select";
import {
  MAX_WEBHOOKS_PER_USER,
  generateWebhookSecret,
  validateWebhookUrl,
} from "@/lib/webhooks";

/** GET /api/webhooks — secrets are never returned after creation. */
export async function GET() {
  try {
    const user = await getUser();
    if (!user) return unauthorized();
    const denied = rejectTokenAuth(user);
    if (denied) return denied;

    const hooks = await prisma.webhook.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: webhookSelect,
    });
    return NextResponse.json(hooks);
  } catch (error) {
    return serverError("GET_WEBHOOKS", error);
  }
}

/** POST /api/webhooks {url, events} — the signing secret is returned once. */
export async function POST(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();
    const denied = rejectTokenAuth(user);
    if (denied) return denied;

    const parsed = createWebhookSchema.safeParse(await readJson(request));
    if (!parsed.success) return badRequest(parsed.error);

    const urlError = await validateWebhookUrl(parsed.data.url);
    if (urlError) return badRequest(urlError);

    const count = await prisma.webhook.count({ where: { userId: user.id } });
    if (count >= MAX_WEBHOOKS_PER_USER) {
      return forbidden(`You can have at most ${MAX_WEBHOOKS_PER_USER} webhooks`);
    }

    const secret = generateWebhookSecret();
    const created = await prisma.webhook.create({
      data: { userId: user.id, url: parsed.data.url, events: parsed.data.events, secret },
      select: webhookSelect,
    });
    return NextResponse.json({ ...created, secret }, { status: 201 });
  } catch (error) {
    return serverError("CREATE_WEBHOOK", error);
  }
}
