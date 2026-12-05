import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import { createHmac } from "node:crypto";

vi.mock("@/lib/getUser", () => ({ default: vi.fn() }));

import { prisma } from "@/lib/prisma/prisma";
import { DAY_MS, dayKey, startOfDay } from "@/lib/dates";
import { settleDeliveries, signPayload } from "@/lib/webhooks";
import * as tasksRoute from "@/app/api/tasks/route";
import * as taskRoute from "@/app/api/tasks/[id]/route";
import * as overviewRoute from "@/app/api/overview/route";
import * as insightsRoute from "@/app/api/insights/route";
import * as searchRoute from "@/app/api/search/route";
import * as notificationsRoute from "@/app/api/notification/route";
import * as notificationRoute from "@/app/api/notification/[id]/route";
import * as webhooksRoute from "@/app/api/webhooks/route";
import * as webhookRoute from "@/app/api/webhooks/[id]/route";
import * as webhookTestRoute from "@/app/api/webhooks/[id]/test/route";
import * as feedRoute from "@/app/api/calendar/feed/route";
import * as publicFeedRoute from "@/app/api/calendar/feed/[token]/route";
import * as exportRoute from "@/app/api/export/route";
import * as importRoute from "@/app/api/import/route";
import * as cronRoute from "@/app/api/cron/reminders/route";
import { actAs, addMember, cleanupUsers, hasDb, jsonRequest, makeUser, makeWorkspace, params } from "./helpers";

type User = Awaited<ReturnType<typeof makeUser>>;
type Workspace = Awaited<ReturnType<typeof makeWorkspace>>;

const get = (url: string) => jsonRequest(url, "GET");
const json = async (res: Response) => res.json();
const utcMidnight = () => startOfDay(new Date(), 0);
/** 12:00 UTC, `offset` days from today. */
const noon = (offset: number) => new Date(utcMidnight().getTime() + offset * DAY_MS + 12 * 3_600_000);

describe.skipIf(!hasDb)("UI revamp routes (database)", () => {
  let owner: User, member: User, outsider: User;
  let ws: Workspace, otherWs: Workspace;

  beforeAll(async () => {
    await cleanupUsers();
    [owner, member, outsider] = await Promise.all(["owner", "member", "outsider"].map((n) => makeUser(n)));
    ws = await makeWorkspace(owner.id, "Main");
    await addMember(member.id, ws.id, "MEMBER");
    otherWs = await makeWorkspace(outsider.id, "Private");
  });
  afterAll(async () => {
    await cleanupUsers();
    await prisma.$disconnect();
  });
  beforeEach(() => actAs(owner.id));

  /* ------------------------------------------------------------------ tasks */
  describe("tasks", () => {
    it("stores description, sets completedAt on completion and clears it on reopen", async () => {
      const res = await tasksRoute.POST(
        jsonRequest("/api/tasks", "POST", { title: "Desc task", description: "details", workspaceId: ws.id }),
      );
      expect(res.status).toBe(201);
      const task = await json(res);
      expect(task).toMatchObject({ description: "details", completed: false, completedAt: null });

      const done = await json(
        await taskRoute.PUT(jsonRequest("/x", "PUT", { completed: true }), params({ id: task.id })),
      );
      expect(done.completed).toBe(true);
      expect(new Date(done.completedAt).getTime()).toBeGreaterThan(Date.now() - 10_000);

      const reopened = await json(
        await taskRoute.PUT(jsonRequest("/x", "PUT", { completed: false, description: null }), params({ id: task.id })),
      );
      expect(reopened).toMatchObject({ completed: false, completedAt: null, description: null });

      const logs = await prisma.activityLog.findMany({ where: { taskId: task.id } });
      expect(logs.map((l) => l.action).join("|")).toMatch(/created.*completed.*|completed/);
      expect(logs.some((l) => l.action.startsWith("created"))).toBe(true);
      expect(logs.some((l) => l.action.startsWith("completed"))).toBe(true);
    });

    it("rejects over-long descriptions and creates already-completed tasks with completedAt", async () => {
      const bad = await tasksRoute.POST(
        jsonRequest("/api/tasks", "POST", { title: "x", description: "a".repeat(5001), workspaceId: ws.id }),
      );
      expect(bad.status).toBe(400);
      const ok = await json(
        await tasksRoute.POST(jsonRequest("/api/tasks", "POST", { title: "born done", completed: true, workspaceId: ws.id })),
      );
      expect(ok.completedAt).not.toBeNull();
    });

    it("filters by status, due range, text and limit", async () => {
      const w = await makeWorkspace(owner.id, "Filters");
      const base = utcMidnight().getTime();
      const mk = (title: string, extra: object) =>
        prisma.task.create({ data: { title, userId: owner.id, workspaceId: w.id, ...extra } });
      await mk("alpha open", { dueDate: new Date(base + 1 * DAY_MS) });
      await mk("beta open", { dueDate: new Date(base + 5 * DAY_MS), description: "mentions Zebra" });
      await mk("gamma done", { completed: true, completedAt: new Date(), dueDate: new Date(base + 2 * DAY_MS) });
      await mk("delta nodate", {});

      const titles = async (qs: string) =>
        (await json(await tasksRoute.GET(get(`/api/tasks?workspaceId=${w.id}&${qs}`)))).map((t: { title: string }) => t.title);

      expect(await titles("")).toHaveLength(3); // open by default
      expect(await titles("status=completed")).toEqual(["gamma done"]);
      expect(await titles("status=all")).toHaveLength(4);
      expect(await titles("status=all&q=zebra")).toEqual(["beta open"]); // description, case-insensitive
      expect(await titles("status=all&q=ALPHA")).toEqual(["alpha open"]);

      // [from, to) on dueDate, ascending
      const from = new Date(base + 1 * DAY_MS).toISOString();
      const to = new Date(base + 5 * DAY_MS).toISOString();
      expect(await titles(`status=all&from=${from}&to=${to}`)).toEqual(["alpha open", "gamma done"]);
      expect(await titles("status=all&limit=2")).toHaveLength(2);

      expect((await tasksRoute.GET(get(`/api/tasks?workspaceId=${w.id}&status=bogus`))).status).toBe(400);
      expect((await tasksRoute.GET(get(`/api/tasks?workspaceId=${otherWs.id}`))).status).toBe(403);
    });

    it("notifies the creator when a teammate completes their task", async () => {
      const task = await prisma.task.create({ data: { title: "Teamwork", userId: owner.id, workspaceId: ws.id } });
      actAs(member.id);
      const res = await taskRoute.PUT(jsonRequest("/x", "PUT", { completed: true }), params({ id: task.id }));
      expect(res.status).toBe(200);
      const note = await prisma.notification.findFirst({ where: { userId: owner.id, body: { contains: "Teamwork" } } });
      expect(note).toMatchObject({ kind: "task", href: `/tasks/${task.id}` });
    });
  });

  /* --------------------------------------------------------------- overview */
  describe("overview", () => {
    it("buckets today / overdue / upcoming / noDate and returns the contract shape", async () => {
      const u = await makeUser("ov");
      const w = await makeWorkspace(u.id, "OV");
      const mk = (title: string, extra: object) =>
        prisma.task.create({ data: { title, userId: u.id, workspaceId: w.id, ...extra } });
      await mk("due today", { dueDate: noon(0) });
      await mk("done today", { dueDate: noon(0), completed: true, completedAt: new Date() });
      await mk("overdue", { dueDate: noon(-2) });
      await mk("soon", { dueDate: noon(3) });
      await mk("far", { dueDate: noon(20) });
      await mk("whenever", {});
      await prisma.reminder.create({ data: { title: "R1", reminderDate: noon(1), userId: u.id, workspaceId: w.id } });

      actAs(u.id);
      const res = await overviewRoute.GET(get(`/api/overview?workspaceId=${w.id}&tzOffset=0`));
      expect(res.status).toBe(200);
      const o = await json(res);
      expect(o.today.total).toBe(2);
      expect(o.today.completed).toBe(1);
      expect(o.today.tasks.map((t: { title: string }) => t.title).sort()).toEqual(["done today", "due today"]);
      expect(o.overdue.map((t: { title: string }) => t.title)).toEqual(["overdue"]);
      expect(o.upcoming.map((t: { title: string }) => t.title)).toEqual(["soon"]);
      expect(o.noDate).toBe(1);
      expect(o.week).toHaveLength(7);
      expect(new Date(`${o.week[0].date}T00:00:00Z`).getUTCDay()).toBe(1); // Monday first
      expect(o.week.reduce((s: number, d: { total: number }) => s + d.total, 0)).toBeGreaterThanOrEqual(2);
      expect(o.streak.current).toBeGreaterThanOrEqual(1);
      expect(o.score).toBeGreaterThanOrEqual(0);
      expect(o.reminders).toHaveLength(1);
      expect(o.team).toEqual({ members: 1, openTasks: 5 });
      expect(Array.isArray(o.activity)).toBe(true);

      expect((await overviewRoute.GET(get(`/api/overview?workspaceId=${otherWs.id}`))).status).toBe(403);
      expect((await overviewRoute.GET(get("/api/overview?tzOffset=abc"))).status).toBe(400);
      actAs(null);
      expect((await overviewRoute.GET(get("/api/overview"))).status).toBe(401);
    });

    it("includes workspace activity with user and task", async () => {
      const created = await json(
        await tasksRoute.POST(jsonRequest("/api/tasks", "POST", { title: "Feed me", workspaceId: ws.id })),
      );
      const o = await json(await overviewRoute.GET(get(`/api/overview?workspaceId=${ws.id}`)));
      const entry = o.activity.find((a: { task: { id: string } | null }) => a.task?.id === created.id);
      expect(entry.action).toBe('created "Feed me"');
      expect(entry.user).toMatchObject({ id: owner.id });
      expect(entry.user).not.toHaveProperty("password");
    });
  });

  /* --------------------------------------------------------------- insights */
  describe("insights", () => {
    let u: User, w: Workspace;
    beforeAll(async () => {
      u = await makeUser("ins");
      w = await makeWorkspace(u.id, "INS");
      const mk = (title: string, extra: object) =>
        prisma.task.create({ data: { title, userId: u.id, workspaceId: w.id, ...extra } });
      const tag = await prisma.tag.create({ data: { name: "t-ins", color: "#123456", workspaceId: w.id } });
      const h = 3_600_000;
      await mk("A on time", { priority: "high", completed: true, completedAt: noon(-8), createdAt: new Date(noon(-8).getTime() - 48 * h), dueDate: noon(-5), tags: { connect: [{ id: tag.id }] } });
      await mk("B late", { priority: "low", completed: true, completedAt: noon(-2), createdAt: new Date(noon(-2).getTime() - 72 * h), dueDate: noon(-4) });
      await mk("C no due", { completed: true, completedAt: noon(-1), createdAt: new Date(noon(-1).getTime() - 24 * h) });
      await mk("D overdue", { priority: "high", dueDate: noon(-3), createdAt: noon(-20) });
      await mk("E open", { createdAt: noon(-1) });
      await mk("P previous", { completed: true, completedAt: noon(-35), createdAt: noon(-40) });
    });
    beforeEach(() => actAs(u.id));

    it("computes totals, rates, previous period and the score", async () => {
      const res = await insightsRoute.GET(get(`/api/insights?workspaceId=${w.id}&days=30&tzOffset=0`));
      expect(res.status).toBe(200);
      const i = await json(res);
      expect(i.range.days).toBe(30);
      expect(i.totals).toMatchObject({ created: 5, completed: 3, open: 2, overdue: 1, avgCompletionHours: 48 });
      expect(i.totals.completionRate).toBeCloseTo(0.6);
      expect(i.totals.onTimeRate).toBeCloseTo(0.5);
      expect(i.previous).toEqual({ created: 1, completed: 1 });
      expect(i.streak).toEqual({ current: 2, longest: 2 });
      expect(i.score).toBe(Math.round(100 * (0.5 * 0.6 + 0.3 * 0.5 + 0.2 * Math.min(1, 2 / 7))));
      expect(i.topOverdue).toHaveLength(1);
      expect(i.topOverdue[0].title).toBe("D overdue");
      expect(i.workspaces).toEqual([{ id: w.id, name: "INS", open: 2, completed: 3 }]);
    });

    it("zero-fills the daily series and fills every breakdown", async () => {
      const i = await json(await insightsRoute.GET(get(`/api/insights?workspaceId=${w.id}&days=30&tzOffset=0`)));
      expect(i.daily).toHaveLength(30);
      expect(i.daily[29].date).toBe(dayKey(new Date(), 0));
      expect(new Set(i.daily.map((d: { date: string }) => d.date)).size).toBe(30);
      expect(i.daily.reduce((s: number, d: { created: number }) => s + d.created, 0)).toBe(5);
      expect(i.daily.reduce((s: number, d: { completed: number }) => s + d.completed, 0)).toBe(3);
      expect(i.daily.filter((d: { created: number; completed: number }) => d.created === 0 && d.completed === 0).length).toBeGreaterThan(15);
      expect(i.byPriority.map((p: { priority: string }) => p.priority).sort()).toEqual(["high", "low", "medium", "no_priority"]);
      expect(i.byPriority.find((p: { priority: string }) => p.priority === "high")).toMatchObject({ open: 1, completed: 1 });
      expect(i.byWeekday).toHaveLength(7);
      expect(i.byHour).toHaveLength(24);
      expect(i.byHour[12].completed).toBe(3);
      expect(i.byTag).toEqual([{ tagId: expect.any(String), name: "t-ins", color: "#123456", open: 0, completed: 1 }]);
    });

    it("honours days and tzOffset", async () => {
      const seven = await json(await insightsRoute.GET(get(`/api/insights?workspaceId=${w.id}&days=7&tzOffset=0`)));
      expect(seven.daily).toHaveLength(7);
      expect(seven.totals.completed).toBe(2); // A (-8d) falls outside

      // 23:30 UTC yesterday is "today" for someone at UTC+1 (tzOffset -60).
      const late = await prisma.task.create({
        data: { title: "late night", userId: u.id, workspaceId: w.id, completed: true, createdAt: noon(-3), completedAt: new Date(noon(-1).getTime() + 11.5 * 3_600_000) },
      });
      const key = (tz: number) => dayKey(late.completedAt!, tz);
      expect(key(0)).not.toBe(key(-60));
      for (const tz of [0, -60]) {
        const i = await json(await insightsRoute.GET(get(`/api/insights?workspaceId=${w.id}&days=30&tzOffset=${tz}`)));
        const day = i.daily.find((d: { date: string }) => d.date === key(tz));
        expect(day.completed).toBeGreaterThanOrEqual(1);
      }
      await prisma.task.delete({ where: { id: late.id } });
    });

    it("validates input and enforces workspace access", async () => {
      for (const qs of ["days=6", "days=91", "days=abc", "tzOffset=99999", "workspaceId=nope"]) {
        expect((await insightsRoute.GET(get(`/api/insights?${qs}`))).status).toBe(400);
      }
      expect((await insightsRoute.GET(get(`/api/insights?workspaceId=${otherWs.id}`))).status).toBe(403);
      const all = await json(await insightsRoute.GET(get("/api/insights")));
      expect(all.workspaces.map((x: { id: string }) => x.id)).toEqual([w.id]); // all of THIS user's workspaces
      actAs(null);
      expect((await insightsRoute.GET(get("/api/insights"))).status).toBe(401);
    });
  });

  /* ----------------------------------------------------------------- search */
  describe("search", () => {
    it("finds tasks, tags and workspaces the user can access, max 6 each", async () => {
      const w = await makeWorkspace(owner.id, "Zanzibar HQ");
      await prisma.tag.create({ data: { name: "zanzi-tag", color: "#111111", workspaceId: w.id } });
      for (let i = 0; i < 8; i++) {
        await prisma.task.create({ data: { title: `zanzi task ${i}`, userId: owner.id, workspaceId: w.id } });
      }
      await prisma.task.create({ data: { title: "zanzi secret", userId: outsider.id, workspaceId: otherWs.id } });

      const r = await json(await searchRoute.GET(get("/api/search?q=ZANZI")));
      expect(r.tasks).toHaveLength(6);
      expect(r.tasks.every((t: { title: string }) => t.title !== "zanzi secret")).toBe(true);
      expect(r.tags.map((t: { name: string }) => t.name)).toEqual(["zanzi-tag"]);
      expect(r.workspaces.map((x: { workspacename: string }) => x.workspacename)).toEqual(["Zanzibar HQ"]);
      expect(Object.keys(r.tasks[0]).sort()).toEqual(["completed", "dueDate", "id", "priority", "title", "workspaceId"]);

      const scoped = await json(await searchRoute.GET(get(`/api/search?q=zanzi&workspaceId=${w.id}`)));
      expect(scoped.tasks.length).toBeGreaterThan(0);

      expect((await searchRoute.GET(get("/api/search?q="))).status).toBe(400);
      expect((await searchRoute.GET(get(`/api/search?q=a&workspaceId=${otherWs.id}`))).status).toBe(403);
      actAs(null);
      expect((await searchRoute.GET(get("/api/search?q=a"))).status).toBe(401);
    });
  });

  /* ---------------------------------------------------------- notifications */
  describe("notifications", () => {
    let u: User;
    const seed = async () => {
      await prisma.notification.deleteMany({ where: { userId: u.id } });
      const rows = await Promise.all(
        [0, 1, 2].map((i) =>
          prisma.notification.create({
            data: { userId: u.id, title: `n${i}`, body: "b", kind: i === 0 ? "team" : "info", href: i === 0 ? "/team" : null, read: i === 2, createdAt: new Date(Date.now() - i * 1000) },
          }),
        ),
      );
      return rows;
    };
    beforeAll(async () => {
      u = await makeUser("notif");
    });
    beforeEach(() => actAs(u.id));

    it("lists with the contract shape, unread filter and limit", async () => {
      await seed();
      const all = await json(await notificationsRoute.GET(get("/api/notification")));
      expect(all).toHaveLength(3);
      expect(Object.keys(all[0]).sort()).toEqual(["body", "createdAt", "href", "id", "kind", "read", "title"]);
      expect(all[0]).toMatchObject({ title: "n0", kind: "team", href: "/team" });
      expect(await json(await notificationsRoute.GET(get("/api/notification?unread=true")))).toHaveLength(2);
      expect(await json(await notificationsRoute.GET(get("/api/notification?limit=1")))).toHaveLength(1);
    });

    it("marks one read/unread, marks all read, deletes one and clears all", async () => {
      const [a, b] = await seed();
      const patched = await json(await notificationRoute.PATCH(jsonRequest("/x", "PATCH", { read: true }), params({ id: a.id })));
      expect(patched.read).toBe(true);
      const bare = await notificationRoute.PATCH(new Request("http://localhost/x", { method: "PATCH" }), params({ id: b.id }));
      expect((await json(bare)).read).toBe(true); // body optional, defaults to read
      const unread = await json(await notificationRoute.PATCH(jsonRequest("/x", "PATCH", { read: false }), params({ id: b.id })));
      expect(unread.read).toBe(false);

      const all = await json(await notificationsRoute.PATCH(jsonRequest("/api/notification", "PATCH", { all: true })));
      expect(all).toEqual({ updated: 1 });
      expect((await notificationsRoute.PATCH(jsonRequest("/api/notification", "PATCH", {}))).status).toBe(400);

      expect(await json(await notificationRoute.DELETE(get("/x"), params({ id: a.id })))).toEqual({ deleted: 1 });
      expect((await notificationRoute.DELETE(get("/x"), params({ id: a.id }))).status).toBe(404);
      expect(await json(await notificationsRoute.DELETE())).toEqual({ deleted: 2 });
    });

    it("never touches another user's notifications", async () => {
      const [a] = await seed();
      actAs(outsider.id);
      expect((await notificationRoute.PATCH(jsonRequest("/x", "PATCH", {}), params({ id: a.id }))).status).toBe(404);
      expect((await notificationRoute.DELETE(get("/x"), params({ id: a.id }))).status).toBe(404);
      expect(await json(await notificationsRoute.PATCH(jsonRequest("/x", "PATCH", { all: true })))).toEqual({ updated: 0 });
      expect(await prisma.notification.count({ where: { userId: u.id } })).toBe(3);
    });

    it("accepts only in-app hrefs and a known kind when creating", async () => {
      const post = (b: object) => notificationsRoute.POST(jsonRequest("/api/notification", "POST", { title: "t", body: "b", ...b }));
      expect((await post({ kind: "team", href: "/team" })).status).toBe(201);
      expect((await post({ href: "//evil.example" })).status).toBe(400);
      expect((await post({ href: "https://evil.example" })).status).toBe(400);
      expect((await post({ kind: "bogus" })).status).toBe(400);
    });

    it("is created for the right people by server events", async () => {
      const newbie = await makeUser("added");
      actAs(owner.id);
      const res = await (await import("@/app/api/workspaces/[workspaceId]/members/route")).POST(
        jsonRequest("/x", "POST", { userId: newbie.id, role: "GUEST" }),
        params({ workspaceId: ws.id }),
      );
      expect(res.status).toBe(201);
      const note = await prisma.notification.findFirst({ where: { userId: newbie.id } });
      expect(note).toMatchObject({ kind: "team", href: "/team" });

      vi.stubEnv("CRON_SECRET", "s3cret");
      const rem = await prisma.reminder.create({
        data: { title: "Cron me", reminderDate: new Date(Date.now() - 60_000), userId: newbie.id, workspaceId: ws.id },
      });
      const call = () => cronRoute.GET(new Request("http://localhost/api/cron/reminders", { headers: { authorization: "Bearer s3cret" } }));
      await call();
      await call();
      const notes = await prisma.notification.findMany({ where: { userId: newbie.id, body: `Reminder: ${rem.title}` } });
      expect(notes).toHaveLength(1);
      expect(notes[0].kind).toBe("reminder");
      vi.unstubAllEnvs();
    });
  });

  /* --------------------------------------------------------------- webhooks */
  describe("webhooks", () => {
    let server: Server;
    let url: string;
    let status = 200;
    const received: { headers: Record<string, unknown>; body: string }[] = [];

    beforeAll(async () => {
      server = createServer((req, res) => {
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          received.push({ headers: req.headers, body });
          res.statusCode = status;
          res.end("ok");
        });
      });
      await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
      const addr = server.address() as { port: number };
      url = `http://localhost:${addr.port}/hook`;
    });
    afterAll(() => new Promise<void>((r) => server.close(() => r())));
    beforeEach(() => {
      received.length = 0;
      status = 200;
    });

    const create = async (events = ["task.created", "task.completed"], target = url) => {
      const res = await webhooksRoute.POST(jsonRequest("/api/webhooks", "POST", { url: target, events }));
      return { res, body: await json(res) };
    };

    it("creates (secret once), lists without the secret, patches and deletes", async () => {
      const u = await makeUser("wh");
      actAs(u.id);
      const { res, body } = await create();
      expect(res.status).toBe(201);
      expect(body.secret).toMatch(/^[A-Za-z0-9_-]{32}$/);
      expect(body).toMatchObject({ url, events: ["task.created", "task.completed"], active: true, lastStatus: null });

      const list = await json(await webhooksRoute.GET());
      expect(list).toHaveLength(1);
      expect(JSON.stringify(list)).not.toContain(body.secret);
      expect(list[0]).not.toHaveProperty("secret");

      const patched = await json(await webhookRoute.PATCH(jsonRequest("/x", "PATCH", { active: false, events: ["task.deleted"] }), params({ id: body.id })));
      expect(patched).toMatchObject({ active: false, events: ["task.deleted"] });
      expect((await webhookRoute.PATCH(jsonRequest("/x", "PATCH", { url: "https://10.0.0.1/x" }), params({ id: body.id }))).status).toBe(400);

      actAs(outsider.id); // IDOR
      expect((await webhookRoute.PATCH(jsonRequest("/x", "PATCH", { active: true }), params({ id: body.id }))).status).toBe(404);
      expect((await webhookRoute.DELETE(get("/x"), params({ id: body.id }))).status).toBe(404);
      expect((await webhookTestRoute.POST(get("/x"), params({ id: body.id }))).status).toBe(404);

      actAs(u.id);
      expect((await webhookRoute.DELETE(get("/x"), params({ id: body.id }))).status).toBe(200);
      expect(await json(await webhooksRoute.GET())).toHaveLength(0);
    });

    it("validates urls and events, and caps at 10 per user", async () => {
      const u = await makeUser("whv");
      actAs(u.id);
      const post = (b: object) => webhooksRoute.POST(jsonRequest("/api/webhooks", "POST", b));
      expect((await post({ url: "not a url", events: ["task.created"] })).status).toBe(400);
      expect((await post({ url: "ftp://example.com/x", events: ["task.created"] })).status).toBe(400);
      expect((await post({ url: "http://example.com/x", events: ["task.created"] })).status).toBe(400); // http only for localhost
      expect((await post({ url: "https://user:pw@example.com/x", events: ["task.created"] })).status).toBe(400);
      expect((await post({ url, events: [] })).status).toBe(400);
      expect((await post({ url, events: ["task.exploded"] })).status).toBe(400);
      for (let i = 0; i < 10; i++) expect((await post({ url, events: ["task.created"] })).status).toBe(201);
      expect((await post({ url, events: ["task.created"] })).status).toBe(403);
    });

    it("rejects private, loopback, link-local and mapped addresses in production", async () => {
      const u = await makeUser("whssrf");
      actAs(u.id);
      vi.stubEnv("NODE_ENV", "production");
      try {
        for (const target of [
          "https://127.0.0.1/x",
          "https://localhost/x",
          "http://localhost:3000/x",
          "https://10.1.2.3/x",
          "https://192.168.1.1/x",
          "https://172.16.0.1/x",
          "https://169.254.169.254/latest/meta-data",
          "https://[::1]/x",
          "https://[::ffff:127.0.0.1]/x",
          "https://[::ffff:a9fe:a9fe]/x",
          "https://[fe80::1]/x",
          "https://[fd00::1]/x",
          "https://2130706433/x", // decimal form of 127.0.0.1
        ]) {
          const res = await webhooksRoute.POST(jsonRequest("/api/webhooks", "POST", { url: target, events: ["task.created"] }));
          expect(res.status, target).toBe(400);
        }
        expect(await prisma.webhook.count({ where: { userId: u.id } })).toBe(0);
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("re-checks the target at delivery time", async () => {
      const u = await makeUser("whre");
      const hook = await prisma.webhook.create({ data: { userId: u.id, url: "https://127.0.0.1/x", events: ["task.created"], secret: "s" } });
      actAs(u.id);
      vi.stubEnv("NODE_ENV", "production");
      try {
        const res = await json(await webhookTestRoute.POST(get("/x"), params({ id: hook.id })));
        expect(res).toMatchObject({ status: 0, ok: false });
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("sends a signed ping to a local server and records the result", async () => {
      const u = await makeUser("whping");
      actAs(u.id);
      const { body } = await create();
      const res = await json(await webhookTestRoute.POST(get("/x"), params({ id: body.id })));
      expect(res).toEqual({ status: 200, ok: true });

      expect(received).toHaveLength(1);
      const { headers, body: raw } = received[0];
      expect(headers["x-taskito-event"]).toBe("ping");
      expect(headers["x-taskito-signature"]).toBe(signPayload(body.secret, raw));
      expect(headers["x-taskito-signature"]).toBe(`sha256=${createHmac("sha256", body.secret).update(raw).digest("hex")}`);
      const payload = JSON.parse(raw);
      expect(payload).toMatchObject({ event: "ping" });
      expect(payload.id).toBeTruthy();
      expect(payload.data).toHaveProperty("title");

      const row = await prisma.webhook.findUnique({ where: { id: body.id } });
      expect(row).toMatchObject({ lastStatus: 200 });
      expect(row?.lastDeliveredAt).not.toBeNull();

      status = 500;
      expect(await json(await webhookTestRoute.POST(get("/x"), params({ id: body.id })))).toEqual({ status: 500, ok: false });
    });

    it("does not follow redirects", async () => {
      const u = await makeUser("whredir");
      actAs(u.id);
      const { body } = await create();
      status = 302;
      expect(await json(await webhookTestRoute.POST(get("/x"), params({ id: body.id })))).toEqual({ status: 302, ok: false });
      expect(received).toHaveLength(1);
    });

    it("fires task events to subscribed active webhooks only", async () => {
      const u = await makeUser("whtask");
      const w = await makeWorkspace(u.id, "WH");
      actAs(u.id);
      await create(["task.created", "task.completed", "task.deleted"]);
      const { body: off } = await create(["task.created"]);
      await prisma.webhook.update({ where: { id: off.id }, data: { active: false } });

      const task = await json(await tasksRoute.POST(jsonRequest("/api/tasks", "POST", { title: "Hooked", workspaceId: w.id })));
      await taskRoute.PUT(jsonRequest("/x", "PUT", { completed: true }), params({ id: task.id }));
      await taskRoute.PUT(jsonRequest("/x", "PUT", { title: "renamed" }), params({ id: task.id })); // task.updated: not subscribed
      await taskRoute.DELETE(get("/x"), params({ id: task.id }));
      await settleDeliveries();

      const events = received.map((r) => r.headers["x-taskito-event"]).sort();
      expect(events).toEqual(["task.completed", "task.created", "task.deleted"]);
      const created = JSON.parse(received.find((r) => r.headers["x-taskito-event"] === "task.created")!.body);
      expect(created.data).toMatchObject({ id: task.id, title: "Hooked", workspaceId: w.id });
    });
  });

  /* --------------------------------------------------------- calendar feed */
  describe("calendar feed", () => {
    let u: User, w: Workspace;
    beforeAll(async () => {
      u = await makeUser("cal");
      w = await makeWorkspace(u.id, "CAL");
      const mk = (title: string, extra: object) => prisma.task.create({ data: { title, userId: u.id, workspaceId: w.id, ...extra } });
      await mk("Ship it, now; please", { priority: "high", dueDate: noon(3), description: "line1\nline2" });
      await mk("Plain", { dueDate: noon(5) });
      await mk("Finished", { completed: true, completedAt: new Date(), dueDate: noon(2) });
      await mk("Too far", { dueDate: noon(400) });
      await mk("Too old", { dueDate: noon(-40) });
      await mk("No date", {});
      await prisma.task.create({ data: { title: "Someone else's", userId: outsider.id, workspaceId: otherWs.id, dueDate: noon(3) } });
      await prisma.reminder.create({ data: { title: "Call mom", reminderDate: noon(2), userId: u.id, workspaceId: w.id } });
      await prisma.reminder.create({ data: { title: "Old reminder", reminderDate: noon(-2), userId: u.id, workspaceId: w.id, completed: true } });
    });
    const tokenOf = (feedUrl: string) => feedUrl.split("/").pop()!;
    const fetchFeed = (token: string) => publicFeedRoute.GET(get(`/api/calendar/feed/${token}`), params({ token }));

    it("is null until created, then returns a long random url", async () => {
      actAs(u.id);
      expect(await json(await feedRoute.GET(get("/api/calendar/feed")))).toEqual({ url: null });
      const { url: feedUrl } = await json(await feedRoute.POST(jsonRequest("/api/calendar/feed", "POST")));
      expect(feedUrl).toContain("/api/calendar/feed/");
      expect(tokenOf(feedUrl)).toMatch(/^[A-Za-z0-9_-]{32,}$/);
      expect((await json(await feedRoute.GET(get("/api/calendar/feed")))).url).toBe(feedUrl);
    });

    it("serves .ics without a session with only this user's open tasks and reminders", async () => {
      actAs(u.id);
      const { url: feedUrl } = await json(await feedRoute.POST(jsonRequest("/api/calendar/feed", "POST")));
      actAs(null); // public route: no session at all
      const res = await fetchFeed(tokenOf(feedUrl));
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/calendar");
      const ics = await res.text();
      expect(ics).toContain("BEGIN:VCALENDAR");
      expect(ics).toContain("X-WR-CALNAME:Taskito");
      expect(ics).toMatch(/UID:task-[0-9a-f-]{36}@taskito/);
      expect(ics).toContain("SUMMARY:[High] Ship it\\, now\; please");
      expect(ics).toContain("DESCRIPTION:line1\\nline2");
      expect(ics).toContain("SUMMARY:Plain");
      expect(ics).toMatch(/DTSTART;VALUE=DATE:\d{8}/);
      expect(ics).toContain("SUMMARY:Reminder: Call mom");
      for (const hidden of ["Finished", "Too far", "Too old", "No date", "Someone else", "Old reminder"]) {
        expect(ics).not.toContain(hidden);
      }
      expect(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
      expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
      // accepts a trailing .ics
      expect((await fetchFeed(`${tokenOf(feedUrl)}.ics`)).status).toBe(200);
    });

    it("rotating invalidates the old url; disabling kills it; unknown tokens 404", async () => {
      actAs(u.id);
      const first = tokenOf((await json(await feedRoute.POST(jsonRequest("/x", "POST")))).url);
      const second = tokenOf((await json(await feedRoute.POST(jsonRequest("/x", "POST")))).url);
      expect(second).not.toBe(first);
      actAs(null);
      expect((await fetchFeed(first)).status).toBe(404);
      expect((await fetchFeed(second)).status).toBe(200);
      expect((await fetchFeed("a".repeat(43))).status).toBe(404);
      expect((await fetchFeed("short")).status).toBe(404);

      actAs(u.id);
      expect(await json(await feedRoute.DELETE())).toEqual({ url: null });
      actAs(null);
      expect((await fetchFeed(second)).status).toBe(404);
      expect((await feedRoute.GET(get("/api/calendar/feed"))).status).toBe(401);
      expect((await feedRoute.POST(jsonRequest("/x", "POST"))).status).toBe(401);
    });
  });

  /* ---------------------------------------------------------- export/import */
  describe("export / import", () => {
    it("round-trips tasks (fields, tags, completion) between workspaces", async () => {
      const src = await makeWorkspace(owner.id, "Export src");
      const dst = await makeWorkspace(owner.id, "Import dst");
      const tag = await prisma.tag.create({ data: { name: "rt-tag", color: "#222222", workspaceId: src.id } });
      const due = noon(4);
      await prisma.task.create({ data: { title: "RT open", description: "desc, with \"quotes\"", priority: "high", dueDate: due, userId: owner.id, workspaceId: src.id, tags: { connect: [{ id: tag.id }] } } });
      await prisma.task.create({ data: { title: "RT done", completed: true, completedAt: noon(-1), userId: owner.id, workspaceId: src.id } });

      const res = await exportRoute.GET(get(`/api/export?format=json&workspaceId=${src.id}`));
      expect(res.status).toBe(200);
      expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="taskito-export-.*\.json"$/);
      const exported = await json(res);
      expect(exported.tasks).toHaveLength(2);

      const imp = await json(await importRoute.POST(jsonRequest("/api/import", "POST", { workspaceId: dst.id, tasks: exported.tasks })));
      expect(imp).toEqual({ created: 2, skipped: 0, errors: [] });

      const rows = await prisma.task.findMany({ where: { workspaceId: dst.id }, include: { tags: true }, orderBy: { title: "asc" } });
      expect(rows.map((r) => r.title)).toEqual(["RT done", "RT open"]);
      const open = rows[1];
      expect(open).toMatchObject({ description: "desc, with \"quotes\"", priority: "high", completed: false });
      expect(open.dueDate?.toISOString()).toBe(due.toISOString());
      expect(open.tags.map((t) => t.name)).toEqual(["rt-tag"]); // created in dst
      expect(rows[0]).toMatchObject({ completed: true });
      expect(rows[0].completedAt?.toISOString()).toBe(noon(-1).toISOString());

      // Importing again skips duplicates instead of doubling up.
      const again = await json(await importRoute.POST(jsonRequest("/api/import", "POST", { workspaceId: dst.id, tasks: exported.tasks })));
      expect(again).toMatchObject({ created: 0, skipped: 2 });
    });

    it("exports CSV with the contract columns and neutralises formulas", async () => {
      const w = await makeWorkspace(owner.id, "CSV");
      await prisma.task.create({ data: { title: "=HYPERLINK(\"x\")", priority: "low", userId: owner.id, workspaceId: w.id } });
      const res = await exportRoute.GET(get(`/api/export?format=csv&workspaceId=${w.id}`));
      expect(res.headers.get("content-type")).toContain("text/csv");
      expect(res.headers.get("content-disposition")).toContain("attachment");
      const lines = (await res.text()).trim().split("\r\n");
      expect(lines[0]).toBe("title,description,priority,dueDate,completed,tags");
      expect(lines[1].startsWith("\"'=HYPERLINK")).toBe(true);
      expect((await exportRoute.GET(get("/api/export?format=xml"))).status).toBe(400);
      expect((await exportRoute.GET(get(`/api/export?workspaceId=${otherWs.id}`))).status).toBe(403);
    });

    it("reports bad rows by index, creates unknown tags, and enforces limits and access", async () => {
      const w = await makeWorkspace(owner.id, "Imp");
      const res = await json(
        await importRoute.POST(
          jsonRequest("/api/import", "POST", {
            workspaceId: w.id,
            tasks: [
              { title: "good", tags: ["NewTag", "newtag"], priority: "medium", completed: true },
              { title: "" },
              { title: "bad date", dueDate: "nope" },
              { title: "bad prio", priority: "urgent" },
              "garbage",
            ],
          }),
        ),
      );
      expect(res.created).toBe(1);
      expect(res.errors.map((e: { index: number }) => e.index)).toEqual([1, 2, 3, 4]);
      const tags = await prisma.tag.findMany({ where: { workspaceId: w.id } });
      expect(tags).toHaveLength(1);
      const good = await prisma.task.findFirst({ where: { workspaceId: w.id, title: "good" } });
      expect(good?.completedAt).not.toBeNull();

      const many = Array.from({ length: 501 }, (_, i) => ({ title: `t${i}` }));
      expect((await importRoute.POST(jsonRequest("/x", "POST", { workspaceId: w.id, tasks: many }))).status).toBe(400);
      expect((await importRoute.POST(jsonRequest("/x", "POST", { workspaceId: otherWs.id, tasks: [{ title: "x" }] }))).status).toBe(403);
      actAs(null);
      expect((await importRoute.POST(jsonRequest("/x", "POST", { workspaceId: w.id, tasks: [] }))).status).toBe(401);
    });
  });
});
