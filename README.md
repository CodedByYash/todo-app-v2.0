# Taskito

A task manager with workspaces, tags, reminders, comments, attachments and team roles.
Next.js 16 · React 19 · TypeScript · Tailwind v4 · Prisma 7 + Postgres · NextAuth v4.

## What's in the app

- **Dashboard**: today's focus, quick add, week strip, focus timer, streak, score, overdue, upcoming, reminders, team activity.
- **Tasks**: list or board, view tabs (open, today, upcoming, overdue, no date, done), tag and priority filters.
- **Calendar**: per-day load (free, light, busy, packed) with a high/medium/low/none split, plus a day panel.
- **Analytics**: completion trend, productivity score, heatmap, best weekday and hour, priority and tag breakdowns, tips.
- **Notifications**, **Team**, **Workspaces**, **Tags**, **Settings**.
- **Integrations**: a private calendar feed (.ics), personal API tokens (`Authorization: Bearer tsk_…`), signed webhooks, CSV/JSON import and export. Slack, Notion, Google Calendar and GitHub are marked "Soon".
- Press `Ctrl/Cmd+F` or `K` to search, `N` for a new task, `?` for all shortcuts.

The design system ("Iris": slate + indigo, light/dark/system) lives in `app/globals.css`. The API is described in `docs/API_CONTRACT.md`.

`npm run db:seed` creates 12 demo users, 4 workspaces and about 280 tasks (log in as `alex@taskito.dev` / `Password123!`) and prints a one-time demo API token. Set `CRON_SECRET` on Vercel so the reminder cron can run.

## Run locally

```bash
cp .env.example .env        # fill in DATABASE_URL and NEXTAUTH_SECRET at minimum
npm install
npm run db:migrate          # prisma migrate deploy
npm run db:seed             # demo data
npm run dev
```

Demo logins (after seeding), password `Password123!`:
`alex@taskito.dev`, `sam@taskito.dev`, `jordan@taskito.dev`.

## Sign-in

Email + password, Google and GitHub. Google/GitHub buttons appear only when their env vars are set.
Create the OAuth apps and use these callback URLs:

- Google: `{NEXTAUTH_URL}/api/auth/callback/google`
- GitHub: `{NEXTAUTH_URL}/api/auth/callback/github`

Add one for `http://localhost:3000` and one for your Vercel domain.

## Deploy to Vercel

1. Create a hosted Postgres (Neon, Supabase, Vercel Postgres).
2. Import the repo in Vercel and set the env vars from `.env.example`:
   `DATABASE_URL`, `DIRECT_URL` (non-pooled, used for migrations), `NEXTAUTH_SECRET`
   (`openssl rand -base64 32`), `NEXTAUTH_URL` (your production URL), `GOOGLE_CLIENT_ID/SECRET`,
   `GITHUB_CLIENT_ID/SECRET`, `CRON_SECRET`, and the `AWS_*` S3 vars if you use attachments.
3. Deploy. `vercel.json` runs `prisma generate && prisma migrate deploy && next build`
   and schedules `/api/cron/reminders` (protected by `CRON_SECRET`).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` / `lint` | `tsc --noEmit` / ESLint |
| `npm test` | Unit tests, plus integration tests when `DATABASE_URL` points at a throwaway Postgres |
| `npm run db:migrate:dev` | Create a new migration in development |
| `npm run db:seed` | Idempotent demo data |
