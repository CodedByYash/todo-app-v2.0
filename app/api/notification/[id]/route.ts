import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { prisma } from "@/lib/prisma/prisma";
import { notificationPatchSchema } from "@/lib/schema/schema";
import {
  badRequest,
  notFound,
  readJson,
  serverError,
  unauthorized,
} from "@/lib/api";
import { notificationSelect } from "@/lib/notify";

type Params = { params: Promise<{ id: string }> };

/** PATCH /api/notification/[id] {read?: boolean} — defaults to read. */
export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const { id } = await params;
    // The body is optional (older clients send none).
    const body = (await readJson(request)) ?? {};
    const parsed = notificationPatchSchema.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error);

    const result = await prisma.notification.updateMany({
      where: { id, userId: user.id },
      data: { read: parsed.data.read },
    });
    if (result.count === 0) return notFound("Notification not found");

    const updated = await prisma.notification.findUnique({
      where: { id },
      select: notificationSelect,
    });
    return NextResponse.json(updated);
  } catch (error) {
    return serverError("PATCH_NOTIFICATION", error);
  }
}

/** DELETE /api/notification/[id] */
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const { id } = await params;
    const result = await prisma.notification.deleteMany({
      where: { id, userId: user.id },
    });
    if (result.count === 0) return notFound("Notification not found");
    return NextResponse.json({ deleted: result.count });
  } catch (error) {
    return serverError("DELETE_NOTIFICATION", error);
  }
}
