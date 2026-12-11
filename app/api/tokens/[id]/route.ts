import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { prisma } from "@/lib/prisma/prisma";
import { notFound, rejectTokenAuth, serverError, unauthorized } from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

/** DELETE /api/tokens/[id] — revoke one of the caller's tokens. */
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();
    const denied = rejectTokenAuth(user);
    if (denied) return denied;

    const { id } = await params;
    const result = await prisma.apiToken.deleteMany({
      where: { id, userId: user.id },
    });
    if (result.count === 0) return notFound("Token not found");
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("DELETE_TOKEN", error);
  }
}
