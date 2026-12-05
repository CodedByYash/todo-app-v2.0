import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { after } from "next/server";
import { prisma } from "@/lib/prisma/prisma";

export const WEBHOOK_EVENTS = [
  "task.created",
  "task.updated",
  "task.completed",
  "task.deleted",
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export const MAX_WEBHOOKS_PER_USER = 10;
const TIMEOUT_MS = 5_000;

export const generateWebhookSecret = () => randomBytes(24).toString("base64url");

/** `sha256=<hex hmac of the raw body>`, the X-Taskito-Signature header value. */
export const signPayload = (secret: string, rawBody: string) =>
  `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;

/* ------------------------------ SSRF guard ------------------------------- */

function parseIPv4(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return nums.every((n) => n >= 0 && n <= 255) ? nums : null;
}

function isPrivateIPv4(o: number[]): boolean {
  const [a, b, c] = o;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // link-local + cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224 // multicast, reserved, broadcast
  );
}

/** Expands an IPv6 literal to 8 16-bit groups, or null when malformed. */
function parseIPv6(ip: string): number[] | null {
  let addr = ip.split("%")[0].toLowerCase();
  // Embedded IPv4 tail (::ffff:1.2.3.4) -> two hex groups.
  const tail = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    const v4 = parseIPv4(tail[1]);
    if (!v4) return null;
    const hi = ((v4[0] << 8) | v4[1]).toString(16);
    const lo = ((v4[2] << 8) | v4[3]).toString(16);
    addr = addr.slice(0, -tail[1].length) + `${hi}:${lo}`;
  }
  const halves = addr.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...rest];
  const nums = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return nums.length === 8 && nums.every((n) => !Number.isNaN(n)) ? nums : null;
}

const v4FromGroups = (hi: number, lo: number) => [hi >> 8, hi & 255, lo >> 8, lo & 255];

/** True for loopback, private, link-local, metadata, multicast … addresses. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, "");
  const kind = isIP(ip);
  if (kind === 4) {
    const o = parseIPv4(ip);
    return o === null || isPrivateIPv4(o);
  }
  if (kind === 6) {
    const g = parseIPv6(ip);
    if (!g) return true;
    const allZeroUntil = (n: number) => g.slice(0, n).every((x) => x === 0);
    if (allZeroUntil(7) && g[7] <= 1) return true; // :: and ::1
    if (allZeroUntil(5) && g[5] === 0xffff) return isPrivateIPv4(v4FromGroups(g[6], g[7])); // ::ffff:a.b.c.d
    if (allZeroUntil(6)) return true; // IPv4-compatible ::a.b.c.d (deprecated)
    if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
      return isPrivateIPv4(v4FromGroups(g[6], g[7])); // NAT64
    }
    if (g[0] === 0x2002) return isPrivateIPv4(v4FromGroups(g[1], g[2])); // 6to4
    if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo
    if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((g[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local
    if ((g[0] & 0xff00) === 0xff00) return true; // multicast
    if (g[0] === 0x2001 && g[1] === 0xdb8) return true; // documentation
    return false;
  }
  return true; // not an IP: treat as unsafe
}

const isDevLocalhost = (hostname: string) =>
  process.env.NODE_ENV !== "production" &&
  (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]");

/**
 * Validates a webhook target. Returns an error message, or null when OK.
 * In production the host is resolved and every address must be public.
 * Called when saving AND before every delivery.
 */
export async function validateWebhookUrl(raw: string): Promise<string | null> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "Invalid URL";
  }
  if (url.username || url.password) return "URLs with credentials are not allowed";

  const devLocal = isDevLocalhost(url.hostname);
  if (url.protocol === "http:") {
    if (!devLocal) return "Webhook URLs must use https";
  } else if (url.protocol !== "https:") {
    return "Webhook URLs must use https";
  }
  if (devLocal) return null;

  if (process.env.NODE_ENV !== "production") {
    // Outside production only localhost is special-cased; still refuse literal
    // private IPs so tests and previews behave like production.
    if (isIP(url.hostname.replace(/^\[|\]$/g, "")) && isPrivateAddress(url.hostname)) {
      return "URL must not point to a private or local address";
    }
    return null;
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost")) {
    return "URL must not point to a private or local address";
  }
  if (isIP(host)) {
    return isPrivateAddress(host) ? "URL must not point to a private or local address" : null;
  }
  try {
    const addresses = await lookup(host, { all: true, verbatim: true });
    if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
      return "URL must not point to a private or local address";
    }
  } catch {
    return "Could not resolve the webhook host";
  }
  return null;
}

/* -------------------------------- delivery ------------------------------- */

type WebhookRow = {
  id: string;
  url: string;
  secret: string;
};

/** Pending background deliveries; lets tests wait for them. */
const pending = new Set<Promise<unknown>>();
export const settleDeliveries = async () => {
  while (pending.size) await Promise.allSettled([...pending]);
};

/**
 * POSTs one signed event. Never throws; records lastStatus (0 = network error,
 * timeout, blocked target) and lastDeliveredAt.
 */
export async function deliverWebhook(
  hook: WebhookRow,
  event: WebhookEvent | "ping",
  data: unknown,
): Promise<{ status: number; ok: boolean; error?: string }> {
  let status = 0;
  let error: string | undefined;
  try {
    const blocked = await validateWebhookUrl(hook.url);
    if (blocked) {
      error = blocked;
    } else {
      const body = JSON.stringify({
        id: randomUUID(),
        event,
        createdAt: new Date().toISOString(),
        data,
      });
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(hook.url, {
          method: "POST",
          redirect: "manual",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "Taskito-Webhooks/1.0",
            "X-Taskito-Event": event,
            "X-Taskito-Signature": signPayload(hook.secret, body),
          },
          body,
        });
        status = res.status;
        await res.body?.cancel().catch(() => undefined);
      } finally {
        clearTimeout(timer);
      }
    }
  } catch (e) {
    error = e instanceof Error && e.name === "AbortError" ? "Timed out" : "Request failed";
  }

  await prisma.webhook
    .update({
      where: { id: hook.id },
      data: { lastStatus: status, lastDeliveredAt: new Date() },
    })
    .catch(() => undefined); // webhook may have been deleted meanwhile

  return { status, ok: status >= 200 && status < 300, ...(error && { error }) };
}

/**
 * Fires `event` at the user's active webhooks that subscribe to it. Runs in
 * `after()` so serverless platforms keep the function alive until done.
 */
export function dispatchWebhooks(userId: string, event: WebhookEvent, data: unknown) {
  const run = async () => {
    try {
      const hooks = await prisma.webhook.findMany({
        where: { userId, active: true, events: { has: event } },
        select: { id: true, url: true, secret: true },
      });
      await Promise.allSettled(hooks.map((h) => deliverWebhook(h, event, data)));
    } catch (error) {
      console.error("[webhooks]", error);
    }
  };

  try {
    after(run);
  } catch {
    // Outside a request scope (tests, scripts): run immediately, trackably.
    const p = run().finally(() => pending.delete(p));
    pending.add(p);
  }
}
