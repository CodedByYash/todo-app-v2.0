# Taskito API contract (UI revamp)

All routes require a session cookie (or a personal access token, see Integrations) unless marked **public**.
Errors are always `{ "error": string | issues }` with the usual status codes (400/401/403/404/409/500).
Dates are ISO-8601 strings. "Day" bucketing uses the client's timezone: pass `tzOffset` = `new Date().getTimezoneOffset()` (minutes, same sign as JS) wherever a route returns per-day or per-hour data.

## Schema changes (one new migration)

- `Task.description String?`, `Task.completedAt DateTime?` (set to `now()` when `completed` flips to true, cleared when it flips to false; seed and import set it explicitly). Index `(userId, completedAt)` and `(workspaceId, dueDate)`.
- `Notification.kind String @default("info")` (`info | task | reminder | team | system`) and `Notification.href String?`.
- `UserPreference.calendarToken String? @unique` (random 32+ chars, for the .ics feed).
- `ApiToken { id, userId, name, prefix, hashedToken @unique, lastUsedAt?, createdAt }` — cascade on user delete.
- `Webhook { id, userId, url, events String[], secret, active Boolean @default(true), lastStatus Int?, lastDeliveredAt DateTime?, createdAt }` — cascade on user delete.

## Tasks

`Task` (list shape): `{ id, title, description: string|null, completed, completedAt: string|null, priority: "no_priority"|"low"|"medium"|"high", dueDate: string|null, createdAt, updatedAt, workspaceId, tags: {id,name,color}[] }`

- `GET /api/tasks?workspaceId&status=open|completed|all&from&to&q&limit`
  - `status` default `open` (backwards compatible). `from`/`to` filter `dueDate` in `[from, to)`. `q` is a case-insensitive title/description contains. `limit` default 500, max 1000. Newest first unless `from`/`to` given (then `dueDate asc`).
- `POST /api/tasks` and `PUT /api/tasks/[id]` accept the existing fields plus `description` (≤ 5000 chars, nullable).
- Task create/update/complete/delete fire webhooks (see below) and write an `ActivityLog` row (`"created …"`, `"completed …"`).

## Overview (dashboard)

`GET /api/overview?workspaceId&tzOffset` →

```
{
  today:    { total, completed, tasks: Task[] },       // due today (any status), max 20
  overdue:  Task[],                                     // open, dueDate < start of today, max 20, oldest first
  upcoming: Task[],                                     // open, due in next 7 days excluding today, max 20
  noDate:   number,                                     // open tasks with no due date
  week:     { date: "YYYY-MM-DD", total, completed }[], // Mon..Sun of the current week, by due date
  streak:   { current, longest },                       // consecutive days with >=1 completion, ending today or yesterday
  score:    number,                                     // 0-100, see Insights
  reminders:{ id, title, body, reminderDate, completed }[], // next 5 incomplete
  activity: { id, action, createdAt, user:{id,name,email}, task:{id,title}|null }[], // latest 12 in workspace
  team:     { members: number, openTasks: number }
}
```

## Insights (analytics)

`GET /api/insights?workspaceId&days=30&tzOffset` (`days` 7–90, default 30; omit `workspaceId` for all the user's workspaces) →

```
{
  range:   { from, to, days },
  totals:  { created, completed, open, overdue, completionRate /*0-1*/, onTimeRate /*0-1 of completed with dueDate that were done by it*/, avgCompletionHours /*createdAt→completedAt*/ },
  previous:{ created, completed },                      // the equally long period before `from`
  daily:   { date, created, completed }[],              // one entry per day in range, zero-filled
  byPriority: { priority, open, completed }[],          // all 4 priorities, always present
  byTag:   { tagId, name, color, open, completed }[],   // top 8 by total
  byWeekday: { weekday /*0=Sun*/, completed }[],        // 7 entries
  byHour:  { hour /*0-23*/, completed }[],              // 24 entries
  streak:  { current, longest },
  workspaces: { id, name, open, completed }[],
  score:   number,                                      // 0-100 = round(100*(0.5*completionRate + 0.3*onTimeRate + 0.2*min(1, streak.current/7)))
  topOverdue: { id, title, dueDate, priority }[]        // max 5, most overdue first
}
```

## Search (navbar Ctrl+F palette)

`GET /api/search?q&workspaceId` (q ≥ 1 char) → `{ tasks: {id,title,priority,completed,dueDate,workspaceId}[], tags: {id,name,color,workspaceId}[], workspaces: {id,workspacename}[] }` — max 6 each, only workspaces the user can access.

## Notifications

- `GET /api/notification?limit&unread=true` → `Notification[]` where `Notification = { id, title, body, kind, href, read, createdAt }`.
- `PATCH /api/notification` body `{ "all": true }` → marks everything read → `{ updated: number }`.
- `PATCH /api/notification/[id]` body `{ "read": boolean }` (default true).
- `DELETE /api/notification/[id]` and `DELETE /api/notification` (clear all) → `{ deleted: number }`.
- Server-side events that create notifications for the right users: task assigned/completed in a shared workspace, added to a workspace, reminder due (cron).

## Integrations

### Personal access tokens (REST API)
- `GET /api/tokens` → `{ id, name, prefix, lastUsedAt, createdAt }[]`
- `POST /api/tokens {name}` → `201 { id, name, prefix, createdAt, token }` — `token` (`tsk_` + 32 random url-safe chars) is returned **once**; only its SHA-256 is stored. Max 10 per user.
- `DELETE /api/tokens/[id]`
- Any `/api/*` route (except `/api/auth/*`, `/api/tokens*`) accepts `Authorization: Bearer tsk_…`. `getUser()` resolves it, updates `lastUsedAt`. `proxy.ts` lets such requests through to the route (the route still returns 401 for a bad token). Tokens can never mint tokens or read/modify webhooks.

### Webhooks
- `GET /api/webhooks` → `{ id, url, events, active, lastStatus, lastDeliveredAt, createdAt }[]` (secret never returned after creation)
- `POST /api/webhooks {url, events}` → `201 {..., secret}` once. Events: `task.created | task.updated | task.completed | task.deleted`. Max 10 per user. URL must be `https:` (plain `http:` only when `NODE_ENV !== "production"` and host is localhost) and must not resolve to private/loopback/link-local addresses in production.
- `PATCH /api/webhooks/[id] {url?, events?, active?}`, `DELETE /api/webhooks/[id]`
- `POST /api/webhooks/[id]/test` → sends a `ping` event, returns `{ status, ok }`.
- Delivery: `POST` JSON `{ id, event, createdAt, data: Task }`, headers `X-Taskito-Event`, `X-Taskito-Signature: sha256=<hex hmac of raw body with secret>`, 5 s timeout, no retries, run with `after()` so serverless doesn't drop it; store `lastStatus`/`lastDeliveredAt`.

### Calendar feed (.ics)
- `GET /api/calendar/feed` → `{ url: string | null }` for the current user. `POST /api/calendar/feed` creates or **rotates** the token → `{ url }`. `DELETE` disables it.
- `GET /api/calendar/feed/[token]` **public** (no session; whitelist in `proxy.ts`) → `text/calendar` with one all-day `VEVENT` per open task that has a due date (last 30 days … next 365) and one timed `VEVENT` per incomplete reminder. `UID` stable (`task-<id>@taskito`), summary prefixed with priority (`[High] …`), `X-WR-CALNAME:Taskito`. Unknown token → 404.

### Import / export
- `GET /api/export?format=json|csv&workspaceId` → file download (`Content-Disposition: attachment`). CSV columns: `title,description,priority,dueDate,completed,tags`.
- `POST /api/import {workspaceId, tasks: {title, description?, priority?, dueDate?, completed?, tags?: string[]}[]}` (≤ 500) → `{ created, skipped, errors: {index, message}[] }`. Unknown tags are created in the workspace. The UI parses CSV client-side.

## Seed data (`npm run db:seed`, idempotent)

Demo password stays `Password123!`. At least 12 demo users (`@taskito.dev`) with realistic names, 4 workspaces (a personal one for Alex, a 9-person product team, a 5-person design studio, a 4-person family/household one) with every role represented (OWNER, ADMIN, MEMBER, GUEST), 10+ tags, **150+ tasks spread over the last 90 days and next 30 days** with realistic `createdAt`/`completedAt` (weekday-heavy, afternoon-heavy completions, a few overdue, a few with no date, mixed priorities), subtasks, comments, activity logs, reminders and **40+ notifications** of every `kind` for Alex (read and unread) plus some for others. Also seed one API token (`tsk_demo…` is NOT stored in plaintext in the repo; print it once on seed instead) and one webhook-less state.
