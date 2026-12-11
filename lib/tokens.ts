import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma/prisma";

export const TOKEN_PREFIX = "tsk_";
const TOKEN_FORMAT = /^tsk_[A-Za-z0-9_-]{32}$/;

export const hashToken = (raw: string) =>
  createHash("sha256").update(raw).digest("hex");

/** `tsk_` + 32 url-safe random characters (192 bits of entropy). */
export function generateApiToken() {
  const token = `${TOKEN_PREFIX}${randomBytes(24).toString("base64url")}`;
  return { token, prefix: token.slice(0, 8), hashedToken: hashToken(token) };
}

/** Looks a raw token up by its hash. Returns the owning user or null. */
export async function resolveApiToken(raw: string) {
  if (!TOKEN_FORMAT.test(raw)) return null;
  const record = await prisma.apiToken.findUnique({
    where: { hashedToken: hashToken(raw) },
    select: {
      id: true,
      lastUsedAt: true,
      user: {
        select: { id: true, name: true, email: true, onboardingCompleted: true },
      },
    },
  });
  if (!record) return null;

  // Avoid a write on every request: refresh at most once a minute.
  const stale =
    !record.lastUsedAt || Date.now() - record.lastUsedAt.getTime() > 60_000;
  if (stale) {
    await prisma.apiToken
      .update({ where: { id: record.id }, data: { lastUsedAt: new Date() } })
      .catch(() => undefined);
  }
  return record.user;
}
