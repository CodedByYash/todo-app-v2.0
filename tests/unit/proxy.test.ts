import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const getToken = vi.fn();
vi.mock("next-auth/jwt", () => ({ getToken: (...a: unknown[]) => getToken(...a) }));

import { proxy } from "@/proxy";

const req = (path: string) => new NextRequest(`http://localhost:3000${path}`);
const loc = (r: Response) => r.headers.get("location");

beforeEach(() => getToken.mockReset());

describe("proxy (route protection)", () => {
  it("returns 401 JSON for protected APIs when signed out", async () => {
    getToken.mockResolvedValue(null);
    const r = await proxy(req("/api/tasks"));
    expect(r.status).toBe(401);
  });

  it("redirects signed-out page visits to sign-in with a callback", async () => {
    getToken.mockResolvedValue(null);
    for (const p of ["/dashboard", "/workspace", "/team", "/tags"]) {
      const r = await proxy(req(p));
      expect(r.status).toBe(307);
      expect(loc(r)).toContain("/auth/signin?callbackUrl=");
    }
  });

  it("leaves the landing page and auth pages open to signed-out users", async () => {
    getToken.mockResolvedValue(null);
    for (const p of ["/", "/auth/signin", "/auth/signup", "/auth/error"]) {
      expect((await proxy(req(p))).status).toBe(200);
    }
  });

  it("sends un-onboarded users to onboarding and blocks other APIs", async () => {
    getToken.mockResolvedValue({ id: "u1", onboardingCompleted: false });
    expect(loc(await proxy(req("/dashboard")))).toContain("/onboarding");
    expect((await proxy(req("/api/tasks"))).status).toBe(403);
    expect((await proxy(req("/api/onboarding"))).status).toBe(200);
    expect((await proxy(req("/api/user/me"))).status).toBe(200);
  });

  it("keeps onboarded users out of onboarding and the auth forms", async () => {
    getToken.mockResolvedValue({ id: "u1", onboardingCompleted: true });
    expect(loc(await proxy(req("/onboarding")))).toContain("/dashboard");
    expect(loc(await proxy(req("/auth/signin")))).toContain("/dashboard");
    expect((await proxy(req("/api/tasks"))).status).toBe(200);
  });
});

describe("proxy (calendar feed and API tokens)", () => {
  const withBearer = (path: string, value = "Bearer tsk_" + "a".repeat(32)) =>
    new NextRequest(`http://localhost:3000${path}`, { headers: { authorization: value } });

  it("serves the calendar feed publicly, but not the feed management API", async () => {
    getToken.mockResolvedValue(null);
    expect((await proxy(req("/api/calendar/feed/" + "a".repeat(43)))).status).toBe(200);
    expect((await proxy(req("/api/calendar/feed"))).status).toBe(401);
    expect((await proxy(req("/api/calendar/feed/abc/extra"))).status).toBe(401);
  });

  it("lets bearer-token requests through to API routes", async () => {
    getToken.mockResolvedValue(null);
    for (const p of ["/api/tasks", "/api/overview", "/api/insights?days=7", "/api/export?format=csv"]) {
      expect((await proxy(withBearer(p))).status, p).toBe(200);
    }
  });

  it("never lets bearer tokens reach pages", async () => {
    getToken.mockResolvedValue(null);
    for (const p of ["/dashboard", "/settings", "/tasks"]) {
      const r = await proxy(withBearer(p));
      expect(r.status).toBe(307);
      expect(loc(r)).toContain("/auth/signin");
    }
  });

  it("keeps tokens, webhooks and profile endpoints session-only", async () => {
    getToken.mockResolvedValue(null);
    for (const p of ["/api/tokens", "/api/tokens/abc", "/api/webhooks", "/api/webhooks/x/test", "/api/user", "/api/user/me"]) {
      expect((await proxy(withBearer(p))).status, p).toBe(401);
    }
  });

  it("still rejects missing, malformed and non-tsk bearer credentials", async () => {
    getToken.mockResolvedValue(null);
    for (const value of ["Bearer sk_live_abc", "Bearer", "Basic dHNrXzo=", "tsk_abc"]) {
      expect((await proxy(withBearer("/api/tasks", value))).status, value).toBe(401);
    }
    expect((await proxy(req("/api/tasks"))).status).toBe(401);
  });

  it("does not let a bearer token bypass the onboarding gate for a signed-in session", async () => {
    getToken.mockResolvedValue({ id: "u1", onboardingCompleted: false });
    expect((await proxy(withBearer("/api/tasks"))).status).toBe(403);
  });
});

describe("proxy: cron", () => {
  it("lets /api/cron/* reach the route without a session (the route checks CRON_SECRET)", async () => {
    const res = await proxy(new NextRequest("http://localhost/api/cron/reminders"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});
