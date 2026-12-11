/**
 * Seeds demo data. Safe to re-run: it only removes and recreates users whose
 * email ends in @taskito.dev (and, through cascading deletes, everything they
 * own). Output is reproducible: a fixed PRNG seed, with every date computed
 * relative to "now" so the data always looks current.
 *
 *   npm run db:seed
 */
import "dotenv/config";
import { createHash, randomBytes } from "node:crypto";
import { hash } from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const DEMO_PASSWORD = "Password123!";
const DEMO_DOMAIN = "@taskito.dev";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

/* ------------------------------ deterministic ------------------------------ */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261203);
const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
const chance = (p: number) => rnd() < p;
const pick = <T,>(items: readonly T[]): T => items[Math.floor(rnd() * items.length)];
function weighted<T>(items: readonly (readonly [T, number])[]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rnd() * total;
  for (const [item, w] of items) {
    if ((r -= w) < 0) return item;
  }
  return items[items.length - 1][0];
}
/** Deterministic UUID v4 so reruns produce the same ids. */
function uid() {
  const b = Array.from({ length: 16 }, () => int(0, 255));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/* --------------------------------- time ----------------------------------- */

const NOW = new Date();
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Local-time instant `offsetDays` from today at hh:mm. */
function at(offsetDays: number, hour = 17, minute = 0) {
  const d = new Date(NOW);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d;
}
const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;
const startOfToday = at(0, 0);
const clampPast = (d: Date) => (d.getTime() > NOW.getTime() - 5 * MIN ? new Date(NOW.getTime() - int(5, 240) * MIN) : d);

const COMPLETION_HOURS = [
  [8, 3], [9, 6], [10, 8], [11, 8], [12, 4], [13, 6], [14, 10],
  [15, 12], [16, 12], [17, 9], [18, 5], [19, 3], [20, 2], [21, 1],
] as const;

/* --------------------------------- people --------------------------------- */

const PEOPLE = [
  ["alex", "Alex Rivera", "Product designer, keeps a very long list."],
  ["sam", "Sam Okafor", "Frontend engineer."],
  ["jordan", "Jordan Lee", "Marketing lead."],
  ["priya", "Priya Nair", "Backend engineer. Coffee first, code second."],
  ["marcus", "Marcus Chen", "Engineering manager."],
  ["elena", "Elena Petrova", "Creative director at Studio Nine."],
  ["diego", "Diego Alvarez", "QA engineer."],
  ["hannah", "Hannah Brooks", "Content strategist."],
  ["tomas", "Tomas Ribeiro", "Freelance illustrator."],
  ["aisha", "Aisha Khan", "Customer success."],
  ["liam", "Liam O'Connor", "Data analyst."],
  ["mei", "Mei Tanaka", "Motion designer."],
] as const;

/* ---------------------------------- titles --------------------------------- */

const TITLES = {
  personal: [
    "Book dentist appointment", "Renew passport", "Buy groceries for the weekend", "Fix the leaking kitchen tap",
    "Pay electricity bill", "Schedule annual health check-up", "Call the bank about the card", "Return the Amazon parcel",
    "Plan a weekend trip to the coast", "Renew gym membership", "File quarterly tax estimate", "Clean out the garage",
    "Book car service", "Order new running shoes", "Back up photos to the drive", "Update CV and portfolio",
    "Read two chapters of the DDIA book", "Meal prep for the week", "Cancel unused subscriptions", "Water the plants",
    "Write birthday card for mum", "Sort out insurance renewal", "Declutter the desk", "Plan next month's budget",
    "Sign up for the 10k run", "Fix bike brakes", "Renew library books", "Draft side-project landing page",
    "Take the suit to the tailor", "Reply to old emails",
  ],
  launch: [
    "Finalize pricing page copy", "Design the empty states", "Review pull request #42", "Set up error monitoring",
    "Fix date picker on Safari", "Write the launch announcement", "Prepare demo video script", "Audit accessibility of sign-in",
    "Kick-off meeting notes", "Collect beta feedback", "Load-test the tasks API", "Migrate analytics events to v2",
    "Draft press kit", "Update onboarding checklist", "Fix flaky e2e test on CI", "Add rate limiting to public endpoints",
    "Implement CSV import", "Write release notes for 2.0", "Review security headers", "Set up status page",
    "Translate landing page to Spanish", "Plan launch-day support rota", "Record onboarding walkthrough", "Optimise dashboard query",
    "Create Product Hunt assets", "Refactor notification service", "Write API docs for webhooks", "Triage beta bug reports",
    "Design the insights charts", "Review pricing experiments", "Prepare investor update", "Sync with legal on terms",
    "Add dark mode QA pass", "Implement calendar feed", "Draft customer email sequence", "Upgrade dependencies",
    "Set up feature flags", "Review database indexes", "Write migration runbook", "Schedule launch retro",
  ],
  studio: [
    "Moodboard for the Nova rebrand", "Logo variations round 2", "Client presentation deck", "Export icon set to SVG",
    "Review typography scale", "Illustrate onboarding spot art", "Prepare brand guidelines PDF", "Colour palette accessibility check",
    "Motion study for the hero", "Print proofs for the packaging", "Invoice Nova for milestone 2", "Photoshoot shot list",
    "Update studio portfolio site", "Feedback session with Orbit team", "Design social templates", "Kerning pass on the wordmark",
    "Storyboard the 30s explainer", "Build component library in Figma", "Weekly critique prep", "Archive finished projects",
    "Source stock illustrations", "Pitch deck for Harbor Coffee", "Review contractor contracts", "Refresh the case studies",
  ],
  family: [
    "Plan Sunday dinner", "Book flights for the holidays", "Parent-teacher meeting", "Renew car insurance",
    "Take bins out", "Fix the garden fence", "Buy birthday present for Ravi", "Family photo album",
    "Deep clean the kitchen", "Pay council tax", "Schedule boiler service", "Weekly grocery run",
    "Sort the school forms", "Plan the summer holiday", "Return library books", "Organise the pantry",
    "Wash the car", "Call grandparents", "Order new school uniforms", "Clear the loft",
  ],
} as const;

const DESCRIPTIONS = [
  "Needs a quick pass before the next sync. Keep it short and link the doc.",
  "Blocked on feedback; ping the team if there is no reply by Thursday.",
  "Follow the checklist in the wiki and note any surprises.",
  "Nice-to-have, but would save us a lot of time later.",
  "Context: came up in the last retro. See the thread for details.",
  "Aim to finish this in one sitting; it's smaller than it looks.",
  "Check with finance before spending anything over budget.",
  "Draft first, then get a second pair of eyes on it.",
];

const COMMENTS = [
  "Can we land this before the 3pm sync?", "Yes, just waiting on the migration check.",
  "Looks good to me, shipping it.", "I added a few notes in the doc.",
  "Moving the due date, this slipped a bit.", "Done on my side, over to you.",
  "Can someone double-check the copy?", "Great progress, thanks for pushing on this.",
  "I'm stuck on the staging environment, any ideas?", "Pairing on this tomorrow morning.",
  "Let's split this into smaller tasks.", "Updated the spec with the new edge cases.",
];

/* --------------------------------- main ----------------------------------- */

type Priority = "low" | "medium" | "high" | "no_priority";
type SeedTask = {
  id: string;
  title: string;
  description: string | null;
  priority: Priority;
  dueDate: Date | null;
  completed: boolean;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
  workspaceId: string;
  tagIds: string[];
  parentTaskId: string | null;
};

async function main() {
  // Remove previous demo data (workspaces owned by demo users cascade).
  await prisma.user.deleteMany({ where: { email: { endsWith: DEMO_DOMAIN } } });

  const password = await hash(DEMO_PASSWORD, 10);
  const users: Record<string, { id: string; name: string; email: string }> = {};
  for (const [key, name, bio] of PEOPLE) {
    const id = uid();
    const email = `${key}${DEMO_DOMAIN}`;
    await prisma.user.create({
      data: {
        id,
        email,
        name,
        bio,
        password,
        emailVerified: new Date(),
        onboardingCompleted: true,
        createdAt: at(-100, 10),
        userPreferences: { create: { theme: "SYSTEM" } },
      },
    });
    users[key] = { id, name, email };
  }
  const u = (k: string) => users[k].id;

  // Workspaces ---------------------------------------------------------------
  type Role = "OWNER" | "ADMIN" | "MEMBER" | "GUEST";
  const wsSpecs: {
    key: string;
    name: string;
    description: string;
    type: "PERSONAL" | "PROFESSIONAL";
    org?: string;
    owner: string;
    members: [string, Role][];
  }[] = [
    {
      key: "personal", name: "Alex's workspace", description: "Personal errands and side projects.",
      type: "PERSONAL", owner: "alex", members: [["alex", "OWNER"]],
    },
    {
      key: "launch", name: "Product Launch", description: "Everything for the v2 launch.",
      type: "PROFESSIONAL", org: "Taskito Labs", owner: "alex",
      members: [
        ["alex", "OWNER"], ["sam", "ADMIN"], ["marcus", "ADMIN"], ["jordan", "MEMBER"], ["priya", "MEMBER"],
        ["diego", "MEMBER"], ["hannah", "MEMBER"], ["elena", "MEMBER"], ["aisha", "GUEST"],
      ],
    },
    {
      key: "studio", name: "Studio Nine", description: "Brand and motion design studio.",
      type: "PROFESSIONAL", org: "Studio Nine", owner: "elena",
      members: [["elena", "OWNER"], ["alex", "ADMIN"], ["mei", "MEMBER"], ["hannah", "MEMBER"], ["tomas", "GUEST"]],
    },
    {
      key: "family", name: "Home & Family", description: "Shared household to-dos.",
      type: "PERSONAL", owner: "alex",
      members: [["alex", "OWNER"], ["liam", "ADMIN"], ["aisha", "MEMBER"], ["tomas", "GUEST"]],
    },
  ];

  const ws: Record<string, { id: string; name: string; members: [string, Role][] }> = {};
  for (const w of wsSpecs) {
    const id = uid();
    await prisma.workspace.create({
      data: {
        id,
        workspacename: w.name,
        description: w.description,
        type: w.type,
        organizationName: w.org,
        workspaceSize: w.members.length,
        ownerId: u(w.owner),
        createdAt: at(-95, 9),
        members: { create: w.members.map(([k, role]) => ({ userId: u(k), role })) },
      },
    });
    ws[w.key] = { id, name: w.name, members: w.members };
  }

  await prisma.userPreference.updateMany({
    where: { userId: { in: Object.values(users).map((x) => x.id) } },
    data: { defaultWorkspaceId: ws.launch.id },
  });

  // Tags ---------------------------------------------------------------------
  const tagSpecs: Record<string, [string, string][]> = {
    personal: [["Home", "#0f9d6b"], ["Health", "#e8a33d"], ["Finance", "#14b8a6"], ["Errands", "#64748b"]],
    launch: [["Urgent", "#ef4444"], ["Design", "#8b5cf6"], ["Engineering", "#3b82f6"], ["Marketing", "#ec4899"], ["Bug", "#f97316"], ["Research", "#06b6d4"]],
    studio: [["Branding", "#a855f7"], ["Client", "#22c55e"], ["Illustration", "#eab308"]],
    family: [["Chores", "#84cc16"], ["Kids", "#f43f5e"], ["Travel", "#0ea5e9"]],
  };
  const tags: Record<string, { id: string; name: string }[]> = {};
  for (const [key, list] of Object.entries(tagSpecs)) {
    tags[key] = [];
    for (const [name, color] of list) {
      const id = uid();
      await prisma.tag.create({ data: { id, name, color, workspaceId: ws[key].id } });
      tags[key].push({ id, name });
    }
  }

  // Tasks --------------------------------------------------------------------
  const tasks: SeedTask[] = [];
  const overdueBudget: Record<string, number> = { alex: 7, others: 5 };

  function makeTask(wsKey: string, owner: string, title: string, opts: Partial<SeedTask> = {}): SeedTask {
    const priority = weighted<Priority>([["no_priority", 24], ["low", 20], ["medium", 36], ["high", 20]]);
    let due: Date | null = null;
    let createdAt: Date;
    let completed = false;
    let completedAt: Date | null = null;

    const noDate = chance(0.07);
    if (noDate) {
      createdAt = at(-int(1, 88), int(8, 18), int(0, 59));
      completed = chance(0.2);
    } else {
      const offset = weighted<number>([
        [int(-88, -22), 40], [int(-21, -4), 30], [int(-3, 0), 10], [int(1, 7), 16], [int(8, 30), 14],
      ]);
      let d = at(offset, pick([9, 12, 15, 17, 17, 18]));
      if (isWeekend(d) && chance(0.85)) d = at(offset + (d.getDay() === 6 ? 2 : 1), d.getHours());
      due = d;
      const lead = int(1, 12);
      createdAt = new Date(d.getTime() - lead * DAY - int(0, 6) * HOUR);
      const floor = at(-90, 9);
      if (createdAt < floor) createdAt = new Date(floor.getTime() + int(0, 30) * HOUR);
      if (createdAt.getTime() > NOW.getTime() - HOUR) createdAt = new Date(NOW.getTime() - int(2, 9) * DAY - int(0, 8) * HOUR);

      if (d < startOfToday) {
        const budgetKey = owner === "alex" ? "alex" : "others";
        if (overdueBudget[budgetKey] > 0 && chance(0.12)) {
          overdueBudget[budgetKey]--;
        } else {
          completed = true;
        }
      } else {
        completed = chance(d.getTime() - startOfToday.getTime() < 2 * DAY ? 0.22 : 0.07);
      }
    }
    if (opts.completed !== undefined) completed = opts.completed;

    if (completed) {
      const anchor = due ?? new Date(createdAt.getTime() + int(1, 6) * DAY);
      // Mostly on time (on/before the due day), sometimes 1-3 days late.
      const shift = chance(0.78) ? -weighted<number>([[0, 5], [1, 3], [2, 2], [3, 1]]) : int(1, 3);
      let day = new Date(anchor.getTime() + shift * DAY);
      if (isWeekend(day) && chance(0.85)) day = new Date(day.getTime() - (day.getDay() === 0 ? 2 : 1) * DAY);
      day.setHours(weighted(COMPLETION_HOURS.map(([h, w]) => [h, w] as const)), int(0, 59), 0, 0);
      completedAt = day;
      if (completedAt <= createdAt) completedAt = new Date(createdAt.getTime() + int(30, 600) * MIN);
      completedAt = clampPast(completedAt);
      if (completedAt <= createdAt) createdAt = new Date(completedAt.getTime() - int(2, 48) * HOUR);
    }

    const wsTags = tags[wsKey];
    const tagIds = wsTags.length && chance(0.7)
      ? [...new Set(Array.from({ length: chance(0.3) ? 2 : 1 }, () => pick(wsTags).id))]
      : [];

    const task: SeedTask = {
      id: uid(),
      title,
      description: chance(0.5) ? pick(DESCRIPTIONS) : null,
      priority,
      dueDate: due,
      completed,
      completedAt,
      createdAt,
      updatedAt: completedAt ?? new Date(createdAt.getTime() + int(0, 3) * DAY > NOW.getTime() ? createdAt.getTime() : createdAt.getTime() + int(0, 3) * DAY),
      userId: u(owner),
      workspaceId: ws[wsKey].id,
      tagIds,
      parentTaskId: null,
      ...opts,
    };
    tasks.push(task);
    return task;
  }

  const creators = (key: string) => ws[key].members.filter(([, r]) => r !== "GUEST").map(([k]) => k);
  const plan: [string, number, number][] = [
    // [workspace, alex's tasks, tasks by others]
    ["personal", 38, 0],
    ["launch", 52, 38],
    ["studio", 30, 14],
    ["family", 16, 10],
  ];
  for (const [key, alexCount, otherCount] of plan) {
    const pool = TITLES[key as keyof typeof TITLES];
    const total = alexCount + otherCount;
    let seq = 0;
    for (let i = 0; i < total; i++) {
      const title = pool[seq % pool.length];
      const lap = Math.floor(seq / pool.length);
      seq++;
      const owner = i < alexCount ? "alex" : pick(creators(key).filter((k) => k !== "alex"));
      makeTask(key, owner, lap === 0 ? title : `${pick(["Follow up:", "Revisit:", "Round 2:"])} ${title}`);
    }
  }

  // A completion streak for Alex: at least one finished task every day for the last 9 days.
  const streakKeys = ["personal", "launch", "studio", "family"];
  for (let d = 0; d <= 8; d++) {
    const key = streakKeys[d % streakKeys.length];
    const day = at(-d, weighted(COMPLETION_HOURS.map(([h, w]) => [h, w] as const)), int(0, 59));
    const completedAt = clampPast(day);
    const createdAt = new Date(completedAt.getTime() - int(1, 6) * DAY);
    makeTask(key, "alex", `Wrap up ${pick(["weekly review", "inbox zero", "expense report", "standup notes", "sprint board", "backlog grooming"])} #${d + 1}`, {
      completed: true,
      completedAt,
      createdAt,
      updatedAt: completedAt,
      dueDate: new Date(completedAt.getTime() + int(0, 2) * DAY),
    });
  }

  // Today's agenda for Alex (open, completed and due soon) so the dashboard is lively.
  const todayOpen: [string, string, Priority, number][] = [
    ["launch", "Finalize pricing page copy", "high", 15],
    ["launch", "Prepare launch-day checklist", "high", 17],
    ["personal", "Buy groceries for the weekend", "low", 18],
    ["studio", "Send Nova moodboard feedback", "medium", 16],
  ];
  for (const [key, title, priority, hour] of todayOpen) {
    const due = at(0, Math.max(hour, NOW.getHours() + 1 > 23 ? 23 : hour));
    makeTask(key, "alex", title, { completed: false, completedAt: null, priority, dueDate: due, createdAt: at(-3, 10) });
  }
  makeTask("personal", "alex", "Pay electricity bill", {
    completed: true, priority: "high", dueDate: at(0, 12),
    createdAt: at(-4, 9), completedAt: clampPast(at(0, 8, 30)), updatedAt: clampPast(at(0, 8, 30)),
  });

  // Subtasks: 3 per parent for a sample of open and completed parents.
  const parents = tasks.filter((t) => t.parentTaskId === null).filter((_, i) => i % 9 === 0).slice(0, 24);
  const stepNames = ["Draft outline", "Get review", "Apply feedback", "Final check", "Share with team", "Collect inputs"];
  for (const parent of parents) {
    const n = int(2, 4);
    for (let i = 0; i < n; i++) {
      const done = parent.completed ? true : chance(0.4);
      const createdAt = new Date(parent.createdAt.getTime() + int(0, 3) * HOUR);
      let completedAt: Date | null = null;
      if (done) {
        const base = parent.completedAt ?? new Date(createdAt.getTime() + int(1, 3) * DAY);
        completedAt = clampPast(new Date(Math.max(createdAt.getTime() + 20 * MIN, base.getTime() - int(0, 36) * HOUR)));
        if (completedAt <= createdAt) completedAt = new Date(createdAt.getTime() + 30 * MIN);
      }
      tasks.push({
        id: uid(),
        title: stepNames[i % stepNames.length],
        description: null,
        priority: "no_priority",
        dueDate: parent.dueDate,
        completed: done,
        completedAt,
        createdAt,
        updatedAt: completedAt ?? createdAt,
        userId: parent.userId,
        workspaceId: parent.workspaceId,
        tagIds: [],
        parentTaskId: parent.id,
      });
    }
  }

  // Parents first so the self-reference is valid.
  const ordered = [...tasks.filter((t) => !t.parentTaskId), ...tasks.filter((t) => t.parentTaskId)];
  for (const t of ordered) {
    await prisma.task.create({
      data: {
        id: t.id,
        title: t.title,
        description: t.description,
        priority: t.priority,
        dueDate: t.dueDate,
        completed: t.completed,
        completedAt: t.completedAt,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        userId: t.userId,
        workspaceId: t.workspaceId,
        parentTaskId: t.parentTaskId,
        tags: t.tagIds.length ? { connect: t.tagIds.map((id) => ({ id })) } : undefined,
      },
    });
  }
  const byTitle = (title: string) => tasks.find((t) => t.title === title)!;
  const nameOf = (id: string) => Object.values(users).find((x) => x.id === id)!.name;

  // Versions, comments, activity ------------------------------------------------
  const pricing = byTitle("Finalize pricing page copy");
  await prisma.taskVersion.createMany({
    data: [
      { taskId: pricing.id, version: 1, description: "First draft of plan names and prices." },
      { taskId: pricing.id, version: 2, description: "Shortened the feature list and added the FAQ." },
    ],
  });

  const commentRows: { id?: string; taskId: string; userId: string; content: string; createdAt: Date }[] = [];
  const teamTasks = tasks.filter((t) => !t.parentTaskId && (t.workspaceId === ws.launch.id || t.workspaceId === ws.studio.id || t.workspaceId === ws.family.id));
  for (const t of teamTasks.filter((_, i) => i % 3 === 0).slice(0, 36)) {
    const wsKey = Object.keys(ws).find((k) => ws[k].id === t.workspaceId)!;
    const members = creators(wsKey);
    let when = new Date(t.createdAt.getTime() + int(1, 20) * HOUR);
    for (let i = 0; i < int(1, 3); i++) {
      when = new Date(when.getTime() + int(10, 600) * MIN);
      if (when.getTime() > NOW.getTime() - 5 * MIN) break;
      commentRows.push({ taskId: t.id, userId: u(pick(members)), content: pick(COMMENTS), createdAt: when });
    }
  }
  await prisma.comment.createMany({ data: commentRows });

  const activityRows: { userId: string; taskId: string; action: string; createdAt: Date }[] = [];
  for (const t of tasks) {
    activityRows.push({ userId: t.userId, taskId: t.id, action: `created "${t.title}"`, createdAt: t.createdAt });
    if (t.priority === "high" && chance(0.3)) {
      activityRows.push({ userId: t.userId, taskId: t.id, action: `updated "${t.title}"`, createdAt: new Date(t.createdAt.getTime() + int(1, 30) * HOUR) });
    }
    if (t.completedAt) {
      // In shared workspaces a teammate sometimes finishes the task.
      const wsKey = Object.keys(ws).find((k) => ws[k].id === t.workspaceId)!;
      const actor = ws[wsKey].members.length > 1 && chance(0.2) ? pick(creators(wsKey)) : null;
      activityRows.push({ userId: actor ? u(actor) : t.userId, taskId: t.id, action: `completed "${t.title}"`, createdAt: t.completedAt });
    }
  }
  for (const c of commentRows.slice(0, 20)) {
    activityRows.push({ userId: c.userId, taskId: c.taskId, action: "commented on the task", createdAt: c.createdAt });
  }
  await prisma.activityLog.createMany({ data: activityRows });

  // Reminders ----------------------------------------------------------------
  const reminderRows = [
    { title: "Team sync", body: "Weekly launch check-in.", reminderDate: at(0, 15), userId: "alex", ws: "launch", completed: false },
    { title: "Send invoices", body: "Studio Nine milestone 2.", reminderDate: at(1, 10), userId: "alex", ws: "studio", completed: false },
    { title: "Pick up dry cleaning", body: null, reminderDate: at(2, 17, 30), userId: "alex", ws: "personal", completed: false },
    { title: "Family dinner booking", body: "Call before 6pm.", reminderDate: at(3, 12), userId: "alex", ws: "family", completed: false },
    { title: "Design review", body: "Bring the empty-state explorations.", reminderDate: at(4, 11), userId: "alex", ws: "launch", completed: false },
    { title: "Renew domain", body: null, reminderDate: at(9, 9), userId: "alex", ws: "personal", completed: false },
    { title: "Quarterly planning", body: "Prep three priorities.", reminderDate: at(14, 14), userId: "alex", ws: "launch", completed: false },
    { title: "Pay rent", body: null, reminderDate: at(-1, 9), userId: "alex", ws: "personal", completed: true },
    { title: "Dentist follow-up", body: null, reminderDate: at(-6, 15), userId: "alex", ws: "personal", completed: true },
    { title: "Retro notes", body: null, reminderDate: at(-9, 16), userId: "alex", ws: "launch", completed: true },
    { title: "Standup notes", body: null, reminderDate: at(0, 10), userId: "sam", ws: "launch", completed: false },
    { title: "Release branch cut", body: "Tag v2.0.0-rc1.", reminderDate: at(2, 16), userId: "priya", ws: "launch", completed: false },
    { title: "Client call", body: "Nova kickoff.", reminderDate: at(1, 14), userId: "elena", ws: "studio", completed: false },
    { title: "School pickup", body: null, reminderDate: at(0, 16), userId: "liam", ws: "family", completed: false },
  ];
  await prisma.reminder.createMany({
    data: reminderRows.map((r) => ({
      title: r.title,
      body: r.body,
      reminderDate: r.reminderDate,
      userId: u(r.userId),
      workspaceId: ws[r.ws].id,
      completed: r.completed,
      createdAt: new Date(r.reminderDate.getTime() - 5 * DAY),
    })),
  });

  // Notifications --------------------------------------------------------------
  type N = { title: string; body: string; kind: "info" | "task" | "reminder" | "team" | "system"; href: string | null };
  const alexTasks = tasks.filter((t) => t.userId === u("alex") && !t.parentTaskId);
  const openAlex = alexTasks.filter((t) => !t.completed && t.dueDate);
  const doneAlex = alexTasks.filter((t) => t.completed);
  const teammates = ["Sam Okafor", "Priya Nair", "Marcus Chen", "Jordan Lee", "Elena Petrova", "Mei Tanaka", "Diego Alvarez"];
  const alexNotes: N[] = [];
  for (let i = 0; i < 12; i++) {
    const t = doneAlex[(i * 5) % doneAlex.length];
    alexNotes.push({ kind: "task", title: "Task completed", body: `${pick(teammates)} completed "${t.title}".`, href: `/tasks/${t.id}` });
  }
  for (let i = 0; i < 6; i++) {
    const t = openAlex[(i * 3) % openAlex.length];
    alexNotes.push({ kind: "task", title: "New comment", body: `${pick(teammates)} commented on "${t.title}".`, href: `/tasks/${t.id}` });
  }
  for (let i = 0; i < 8; i++) {
    const t = openAlex[(i * 4 + 1) % openAlex.length];
    alexNotes.push({
      kind: "reminder",
      title: "Task Reminder",
      body: `Task "${t.title}" is ${t.dueDate! < NOW ? "overdue" : "due soon"}.`,
      href: `/tasks/${t.id}`,
    });
  }
  alexNotes.push(
    { kind: "reminder", title: "Reminder due", body: "Reminder: Team sync", href: "/dashboard" },
    { kind: "reminder", title: "Reminder due", body: "Reminder: Send invoices", href: "/dashboard" },
    { kind: "reminder", title: "Reminder due", body: "Reminder: Pay rent", href: "/dashboard" },
    { kind: "team", title: "Added to a workspace", body: "Elena Petrova added you to \"Studio Nine\" as admin.", href: "/team" },
    { kind: "team", title: "Added to a workspace", body: "Liam O'Connor joined \"Home & Family\".", href: "/team" },
    { kind: "team", title: "New teammate", body: "Priya Nair joined \"Product Launch\".", href: "/team" },
    { kind: "team", title: "New teammate", body: "Mei Tanaka joined \"Studio Nine\".", href: "/team" },
    { kind: "team", title: "Role updated", body: "Marcus Chen is now an admin in \"Product Launch\".", href: "/team" },
    { kind: "system", title: "Welcome to Taskito", body: "Press Ctrl+K anywhere to search tasks, tags and workspaces.", href: "/dashboard" },
    { kind: "system", title: "Weekly summary ready", body: "You completed a lot last week. See how you're trending.", href: "/analytics" },
    { kind: "system", title: "API token created", body: "A personal access token \"Demo CLI\" was added to your account.", href: "/settings" },
    { kind: "system", title: "New: calendar feed", body: "Subscribe to your tasks from any calendar app.", href: "/settings" },
    { kind: "info", title: "Tip", body: "Drag tasks between columns on the board to update their status.", href: "/tasks" },
    { kind: "info", title: "Tip", body: "Use tags to group work across workspaces.", href: "/tags" },
    { kind: "info", title: "Heads up", body: "Your Product Launch workspace has 9 members now.", href: "/team" },
    { kind: "info", title: "Streak", body: "You're on a roll. Keep your completion streak going.", href: "/dashboard" },
  );
  // Shuffle deterministically, then spread over the last 14 days (newest unread).
  for (let i = alexNotes.length - 1; i > 0; i--) {
    const j = int(0, i);
    [alexNotes[i], alexNotes[j]] = [alexNotes[j], alexNotes[i]];
  }
  const notificationRows = alexNotes.map((n, i) => {
    const ageMinutes = Math.round(((i + 1) / alexNotes.length) ** 1.6 * 14 * 24 * 60);
    const createdAt = new Date(NOW.getTime() - Math.max(3, ageMinutes - int(0, 90)) * MIN);
    return { ...n, userId: u("alex"), createdAt, read: ageMinutes > 3 * 24 * 60 ? chance(0.9) : chance(0.2) };
  });
  const others: [string, N, number, boolean][] = [
    ["sam", { kind: "reminder", title: "Task Reminder", body: 'Task "Fix date picker on Safari" is overdue.', href: null }, 30, true],
    ["sam", { kind: "task", title: "Task completed", body: "Alex Rivera completed \"Kick-off meeting notes\".", href: null }, 55, false],
    ["sam", { kind: "team", title: "Added to a workspace", body: "Alex Rivera added you to \"Product Launch\" as admin.", href: "/team" }, 24 * 40, true],
    ["jordan", { kind: "task", title: "New comment", body: "Sam Okafor commented on \"Write the launch announcement\".", href: null }, 120, false],
    ["jordan", { kind: "team", title: "Added to a workspace", body: "Alex Rivera added you to \"Product Launch\".", href: "/team" }, 24 * 40, true],
    ["priya", { kind: "system", title: "Welcome to Taskito", body: "Press Ctrl+K anywhere to search.", href: "/dashboard" }, 24 * 30, true],
    ["elena", { kind: "team", title: "New teammate", body: "Alex Rivera joined \"Studio Nine\".", href: "/team" }, 24 * 20, true],
    ["liam", { kind: "reminder", title: "Reminder due", body: "Reminder: School pickup", href: "/dashboard" }, 45, false],
    ["mei", { kind: "info", title: "Tip", body: "Use tags to group work across workspaces.", href: "/tags" }, 600, false],
    ["marcus", { kind: "task", title: "Task completed", body: "Priya Nair completed \"Add rate limiting to public endpoints\".", href: null }, 300, false],
  ];
  for (const [who, n, ageMin, read] of others) {
    notificationRows.push({ ...n, userId: u(who), createdAt: new Date(NOW.getTime() - ageMin * MIN), read });
  }
  await prisma.notification.createMany({ data: notificationRows });

  // API token (printed once; only the SHA-256 is stored) -----------------------
  const token = `tsk_${randomBytes(24).toString("base64url")}`;
  await prisma.apiToken.create({
    data: {
      userId: u("alex"),
      name: "Demo CLI",
      prefix: token.slice(0, 8),
      hashedToken: createHash("sha256").update(token).digest("hex"),
    },
  });

  // Summary ------------------------------------------------------------------
  const openCount = tasks.filter((t) => !t.completed).length;
  const overdueCount = tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < startOfToday).length;
  console.log(`Seeded ${PEOPLE.length} users, ${wsSpecs.length} workspaces, ${Object.values(tags).flat().length} tags.`);
  console.log(`Tasks: ${tasks.length} (${openCount} open, ${overdueCount} overdue), comments: ${commentRows.length}, activity: ${activityRows.length}, reminders: ${reminderRows.length}.`);
  console.log(`Notifications: ${notificationRows.length} (${notificationRows.filter((n) => n.userId === u("alex")).length} for Alex).`);
  console.log("\nDemo logins (password for all: " + DEMO_PASSWORD + ")");
  for (const [key] of PEOPLE) console.log(`  ${users[key].email.padEnd(24)} ${nameOf(users[key].id)}`);
  console.log(`\nDemo API token for alex@taskito.dev (shown once, not stored): ${token}`);
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
