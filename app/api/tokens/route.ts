import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { prisma } from "@/lib/prisma/prisma";
import { createTokenSchema } from "@/lib/schema/schema";
import {
  badRequest,
  forbidden,
  readJson,
  rejectTokenAuth,
  serverError,
  unauthorized,
} from "@/lib/api";
import { generateApiToken } from "@/lib/tokens";

const MAX_TOKENS_PER_USER = 10;

/** GET /api/tokens — the caller's tokens (never the token values). */
export async function GET() {
  try {
    const user = await getUser();
    if (!user) return unauthorized();
    const denied = rejectTokenAuth(user);
    if (denied) return denied;

    const tokens = await prisma.apiToken.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, prefix: true, lastUsedAt: true, createdAt: true },
    });
    return NextResponse.json(tokens);
  } catch (error) {
    return serverError("GET_TOKENS", error);
  }
}

/** POST /api/tokens {name} — the token itself is returned exactly once. */
export async function POST(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();
    const denied = rejectTokenAuth(user);
    if (denied) return denied;

    const parsed = createTokenSchema.safeParse(await readJson(request));
    if (!parsed.success) return badRequest(parsed.error);

    const count = await prisma.apiToken.count({ where: { userId: user.id } });
    if (count >= MAX_TOKENS_PER_USER) {
      return forbidden(`You can have at most ${MAX_TOKENS_PER_USER} tokens`);
    }

    const { token, prefix, hashedToken } = generateApiToken();
    const created = await prisma.apiToken.create({
      data: { userId: user.id, name: parsed.data.name, prefix, hashedToken },
      select: { id: true, name: true, prefix: true, createdAt: true },
    });
    return NextResponse.json({ ...created, token }, { status: 201 });
  } catch (error) {
    return serverError("CREATE_TOKEN", error);
  }
}
