import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { prisma } from "@/lib/prisma/prisma";
import {
  NotificationSchema,
  notificationBulkSchema,
} from "@/lib/schema/schema";
import { badRequest, readJson, serverError, unauthorized } from "@/lib/api";
import { notificationSelect } from "@/lib/notify";
import { z } from "zod";

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).default(100),
  unread: z.enum(["true", "false"]).optional(),
});

/** GET /api/notification?limit&unread=true */
export async function GET(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const query = listQuerySchema.safeParse({
      limit: searchParams.get("limit") ?? undefined,
      unread: searchParams.get("unread") ?? undefined,
    });
    if (!query.success) return badRequest(query.error);

    const notifications = await prisma.notification.findMany({
      where: {
        userId: user.id,
        ...(query.data.unread === "true" && { read: false }),
      },
      orderBy: { createdAt: "desc" },
      take: Math.min(query.data.limit, 500),
      select: notificationSelect,
    });

    return NextResponse.json(notifications);
  } catch (error) {
    return serverError("GET_NOTIFICATIONS", error);
  }
}

/** POST /api/notification — create a notification for yourself. */
export async function POST(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const parsed = NotificationSchema.safeParse(await readJson(request));
    if (!parsed.success) return badRequest(parsed.error);

    const notification = await prisma.notification.create({
      data: { ...parsed.data, href: parsed.data.href ?? null, userId: user.id },
      select: notificationSelect,
    });

    return NextResponse.json(notification, { status: 201 });
  } catch (error) {
    return serverError("POST_NOTIFICATION", error);
  }
}

/** PATCH /api/notification {all:true} — mark everything read. */
export async function PATCH(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const parsed = notificationBulkSchema.safeParse(await readJson(request));
    if (!parsed.success) return badRequest('Body must be { "all": true }');

    const result = await prisma.notification.updateMany({
      where: { userId: user.id, read: false },
      data: { read: true },
    });
    return NextResponse.json({ updated: result.count });
  } catch (error) {
    return serverError("PATCH_NOTIFICATIONS", error);
  }
}

/** DELETE /api/notification — clear all of the caller's notifications. */
export async function DELETE() {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const result = await prisma.notification.deleteMany({
      where: { userId: user.id },
    });
    return NextResponse.json({ deleted: result.count });
  } catch (error) {
    return serverError("DELETE_NOTIFICATIONS", error);
  }
}
