import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

// Use the REAL getUser: only the request headers and the cookie session are faked.
const headersMock = vi.fn();
vi.mock("next/headers", () => ({ headers: () => headersMock() }));
const sessionMock = vi.fn();
vi.mock("next-auth", () => ({ getServerSession: (...a: unknown[]) => sessionMock(...a) }));

import { prisma } from "@/lib/prisma/prisma";
import * as tokensRoute from "@/app/api/tokens/route";
import * as tokenRoute from "@/app/api/tokens/[id]/route";
import * as webhooksRoute from "@/app/api/webhooks/route";
import * as tasksRoute from "@/app/api/tasks/route";
import * as userRoute from "@/app/api/user/route";
import { cleanupUsers, hasDb, jsonRequest, makeUser, makeWorkspace, params } from "./helpers";

type User = Awaited<ReturnType<typeof makeUser>>;

const asSession = (id: string | null) => {
  headersMock.mockResolvedValue(new Headers());
  sessionMock.mockResolvedValue(id ? { user: { id, onboardingCompleted: true } } : null);
};
const asBearer = (token: string, sessionId: string | null = null) => {
  headersMock.mockResolvedValue(new Headers({ authorization: `Bearer ${token}` }));
  sessionMock.mockResolvedValue(sessionId ? { user: { id: sessionId, onboardingCompleted: true } } : null);
};

describe.skipIf(!hasDb)("personal access tokens (database)", () => {
  let user: User, other: User;
  let created: { id: string; token: string; prefix: string; name: string; createdAt: string };

  beforeAll(async () => {
    await cleanupUsers();
    [user, other] = await Promise.all([makeUser("tok"), makeUser("tok-other")]);
    const ws = await makeWorkspace(user.id, "Tok WS");
    await prisma.task.create({ data: { title: "visible via token", userId: user.id, workspaceId: ws.id } });
  });
  afterAll(async () => {
    await cleanupUsers();
    await prisma.$disconnect();
  });
  beforeEach(() => asSession(user.id));

  it("creates a token once, stores only its SHA-256, and never lists it", async () => {
    const res = await tokensRoute.POST(jsonRequest("/api/tokens", "POST", { name: "CLI" }));
    expect(res.status).toBe(201);
    created = await res.json();
    expect(created.token).toMatch(/^tsk_[A-Za-z0-9_-]{32}$/);
    expect(created).toMatchObject({ name: "CLI", prefix: created.token.slice(0, 8) });

    const row = await prisma.apiToken.findUniqueOrThrow({ where: { id: created.id } });
    expect(row.hashedToken).toBe(createHash("sha256").update(created.token).digest("hex"));
    expect(JSON.stringify(row)).not.toContain(created.token);

    const listText = await (await tokensRoute.GET()).text();
    expect(listText).not.toContain(created.token);
    expect(listText).not.toContain(row.hashedToken);
    expect(JSON.parse(listText)[0]).toMatchObject({ id: created.id, name: "CLI", lastUsedAt: null });

    expect((await tokensRoute.POST(jsonRequest("/api/tokens", "POST", { name: "" }))).status).toBe(400);
  });

  it("authenticates API routes with the bearer token and records lastUsedAt", async () => {
    asBearer(created.token);
    const res = await tasksRoute.GET(jsonRequest("/api/tasks", "GET"));
    expect(res.status).toBe(200);
    expect((await res.json()).map((t: { title: string }) => t.title)).toContain("visible via token");
    const row = await prisma.apiToken.findUniqueOrThrow({ where: { id: created.id } });
    expect(row.lastUsedAt).not.toBeNull();

    // Writes work too, as the token's owner.
    const ws = await prisma.workspace.findFirstOrThrow({ where: { ownerId: user.id } });
    const post = await tasksRoute.POST(jsonRequest("/api/tasks", "POST", { title: "via api", workspaceId: ws.id }));
    expect(post.status).toBe(201);
    expect((await prisma.task.findFirstOrThrow({ where: { title: "via api" } })).userId).toBe(user.id);
  });

  it("rejects unknown/malformed tokens, even when a cookie session exists", async () => {
    for (const bad of ["tsk_" + "x".repeat(32), "tsk_short", created.token + "x"]) {
      asBearer(bad, user.id);
      expect((await tasksRoute.GET(jsonRequest("/api/tasks", "GET"))).status).toBe(401);
    }
  });

  it("cannot manage tokens, webhooks or the profile", async () => {
    asBearer(created.token);
    expect((await tokensRoute.GET()).status).toBe(403);
    expect((await tokensRoute.POST(jsonRequest("/api/tokens", "POST", { name: "mint" }))).status).toBe(403);
    expect((await tokenRoute.DELETE(jsonRequest("/x", "DELETE"), params({ id: created.id }))).status).toBe(403);
    expect((await webhooksRoute.GET()).status).toBe(403);
    expect((await webhooksRoute.POST(jsonRequest("/api/webhooks", "POST", { url: "https://example.com/h", events: ["task.created"] }))).status).toBe(403);
    expect((await userRoute.PUT(jsonRequest("/api/user", "PUT", { name: "Hacked" }))).status).toBe(403);
    expect(await prisma.apiToken.count({ where: { userId: user.id } })).toBe(1);
    expect(await prisma.webhook.count({ where: { userId: user.id } })).toBe(0);
  });

  it("revokes tokens (owner only) and revoked tokens stop working", async () => {
    asSession(other.id);
    expect((await tokenRoute.DELETE(jsonRequest("/x", "DELETE"), params({ id: created.id }))).status).toBe(404);

    asSession(user.id);
    expect((await tokenRoute.DELETE(jsonRequest("/x", "DELETE"), params({ id: created.id }))).status).toBe(200);
    expect(await (await tokensRoute.GET()).json()).toEqual([]);

    asBearer(created.token);
    expect((await tasksRoute.GET(jsonRequest("/api/tasks", "GET"))).status).toBe(401);
  });

  it("caps tokens at 10 per user and requires a session", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await tokensRoute.POST(jsonRequest("/api/tokens", "POST", { name: `t${i}` }))).status).toBe(201);
    }
    expect((await tokensRoute.POST(jsonRequest("/api/tokens", "POST", { name: "11th" }))).status).toBe(403);
    asSession(null);
    expect((await tokensRoute.GET()).status).toBe(401);
  });
});
