import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { prisma } from "@/lib/prisma/prisma";
import { canAccessWorkspace } from "@/lib/auth-guards";
import { badRequest, forbidden, readJson, serverError, unauthorized } from "@/lib/api";
import { importSchema, importTaskSchema } from "@/lib/schema/schema";

const MAX_NEW_TAGS = 100;
const dupKey = (title: string, due: Date | null) =>
  `${title.trim().toLowerCase()}|${due?.toISOString() ?? ""}`;

/** POST /api/import {workspaceId, tasks[]} — bulk-create tasks (≤ 500). */
export async function POST(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const parsed = importSchema.safeParse(await readJson(request));
    if (!parsed.success) return badRequest(parsed.error);
    const { workspaceId, tasks } = parsed.data;

    if (!(await canAccessWorkspace(user.id, workspaceId))) {
      return forbidden("Invalid or inaccessible workspace");
    }

    const errors: { index: number; message: string }[] = [];
    const valid: { index: number; data: ReturnType<typeof importTaskSchema.parse> }[] = [];
    tasks.forEach((raw, index) => {
      const item = importTaskSchema.safeParse(raw);
      if (item.success) valid.push({ index, data: item.data });
      else errors.push({ index, message: item.error.issues[0]?.message ?? "Invalid task" });
    });

    // Skip tasks the user already has with the same title and due date.
    const existing = await prisma.task.findMany({
      where: { userId: user.id, workspaceId },
      select: { title: true, dueDate: true },
    });
    const seen = new Set(existing.map((t) => dupKey(t.title, t.dueDate)));
    let skipped = 0;
    const fresh = valid.filter(({ data }) => {
      const due = data.dueDate ? new Date(data.dueDate) : null;
      const key = dupKey(data.title, due);
      if (seen.has(key)) {
        skipped++;
        return false;
      }
      seen.add(key);
      return true;
    });

    // Resolve (and create) tags by case-insensitive name within the workspace.
    const wanted = new Map<string, string>();
    for (const { data } of fresh) {
      for (const name of data.tags ?? []) {
        if (!wanted.has(name.toLowerCase())) wanted.set(name.toLowerCase(), name);
      }
    }
    const tagIds = new Map<string, string>();
    if (wanted.size > 0) {
      const have = await prisma.tag.findMany({
        where: { workspaceId },
        select: { id: true, name: true },
      });
      for (const t of have) tagIds.set(t.name.toLowerCase(), t.id);

      const missing = [...wanted].filter(([key]) => !tagIds.has(key));
      if (missing.length > MAX_NEW_TAGS) {
        return badRequest(`Too many new tags (max ${MAX_NEW_TAGS} per import)`);
      }
      if (missing.length > 0) {
        await prisma.tag.createMany({
          data: missing.map(([, name]) => ({ name, workspaceId })),
          skipDuplicates: true,
        });
        const created = await prisma.tag.findMany({
          where: { workspaceId, name: { in: missing.map(([, n]) => n) } },
          select: { id: true, name: true },
        });
        for (const t of created) tagIds.set(t.name.toLowerCase(), t.id);
      }
    }

    const now = new Date();
    await prisma.$transaction(
      fresh.map(({ data }) => {
        const completed = data.completed ?? false;
        return prisma.task.create({
          data: {
            title: data.title,
            description: data.description ?? null,
            priority: data.priority ?? "no_priority",
            dueDate: data.dueDate ? new Date(data.dueDate) : null,
            completed,
            completedAt: completed
              ? data.completedAt
                ? new Date(data.completedAt)
                : now
              : null,
            userId: user.id,
            workspaceId,
            tags: {
              connect: [
                ...new Set(
                  (data.tags ?? []).flatMap((n) => tagIds.get(n.toLowerCase()) ?? []),
                ),
              ].map((id) => ({ id })),
            },
          },
          select: { id: true },
        });
      }),
    );

    return NextResponse.json({ created: fresh.length, skipped, errors });
  } catch (error) {
    return serverError("IMPORT", error);
  }
}
