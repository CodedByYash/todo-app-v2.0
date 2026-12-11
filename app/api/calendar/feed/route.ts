import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { prisma } from "@/lib/prisma/prisma";
import { serverError, unauthorized } from "@/lib/api";

const feedUrl = (request: Request, token: string) => {
  const base = process.env.NEXTAUTH_URL?.replace(/\/$/, "") ?? new URL(request.url).origin;
  return `${base}/api/calendar/feed/${token}`;
};

/** GET /api/calendar/feed — the caller's feed URL, or null when disabled. */
export async function GET(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const prefs = await prisma.userPreference.findUnique({
      where: { userId: user.id },
      select: { calendarToken: true },
    });
    return NextResponse.json({
      url: prefs?.calendarToken ? feedUrl(request, prefs.calendarToken) : null,
    });
  } catch (error) {
    return serverError("GET_CALENDAR_FEED", error);
  }
}

/** POST /api/calendar/feed — create or rotate the secret feed URL. */
export async function POST(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const token = randomBytes(32).toString("base64url"); // 43 url-safe chars
    await prisma.userPreference.upsert({
      where: { userId: user.id },
      update: { calendarToken: token },
      create: { userId: user.id, calendarToken: token },
    });
    return NextResponse.json({ url: feedUrl(request, token) });
  } catch (error) {
    return serverError("ROTATE_CALENDAR_FEED", error);
  }
}

/** DELETE /api/calendar/feed — disable the feed. */
export async function DELETE() {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    await prisma.userPreference.updateMany({
      where: { userId: user.id },
      data: { calendarToken: null },
    });
    return NextResponse.json({ url: null });
  } catch (error) {
    return serverError("DISABLE_CALENDAR_FEED", error);
  }
}
