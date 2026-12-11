import { getServerSession } from "next-auth";
import { headers } from "next/headers";
import { authOptions } from "@/lib/auth/options";
import { resolveApiToken, TOKEN_PREFIX } from "@/lib/tokens";

export type AuthedUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  onboardingCompleted: boolean;
  /** How the caller authenticated. Personal access tokens get fewer powers. */
  via: "session" | "token";
};

/** The raw `tsk_…` bearer token on the current request, if any. */
async function bearerToken(): Promise<string | null> {
  try {
    const value = (await headers()).get("authorization");
    const match = value?.match(/^Bearer\s+(\S+)$/i);
    return match && match[1].startsWith(TOKEN_PREFIX) ? match[1] : null;
  } catch {
    // Not inside a request scope (scripts, some tests).
    return null;
  }
}

/**
 * Returns the caller: a personal access token (`Authorization: Bearer tsk_…`)
 * or the NextAuth session. A bearer header that doesn't resolve is NOT allowed
 * to fall back to a cookie session.
 */
export default async function getUser(): Promise<AuthedUser | null> {
  const raw = await bearerToken();
  if (raw) {
    const user = await resolveApiToken(raw);
    return user ? { ...user, via: "token" } : null;
  }

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    onboardingCompleted: session.user.onboardingCompleted,
    via: "session",
  };
}
