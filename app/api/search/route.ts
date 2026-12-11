import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { prisma } from "@/lib/prisma/prisma";
import { canAccessWorkspace } from "@/lib/auth-guards";
import { badRequest, forbidden, serverError, unauthorized } from "@/lib/api";
import { accessibleWorkspaceWhere } from "@/lib/workspaces";
import { z } from "zod";

const querySchema = z.object({
  q: z.string().trim().min(1, "q is required").max(100),
  workspaceId: z.uuid().optional(),
});

const LIMIT = 6;

/** GET /api/search?q&workspaceId — the navbar command palette. */
export async function GET(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const query = querySchema.safeParse({
      q: searchParams.get("q") ?? "",
      workspaceId: searchParams.get("workspaceId") ?? undefined,
    });
    if (!query.success) return badRequest(query.error);
    const { q, workspaceId } = query.data;

    if (workspaceId && !(await canAccessWorkspace(user.id, workspaceId))) {
      return forbidden("Invalid or inaccessible workspace");
    }

    const access = accessibleWorkspaceWhere(user.id);
    const inWorkspace = workspaceId ? { workspaceId } : { workspace: access };
    const contains = { contains: q, mode: "insensitive" as const };

    const [tasks, tags, workspaces] = await Promise.all([
      prisma.task.findMany({
        where: { ...inWorkspace, OR: [{ title: contains }, { description: contains }] },
        orderBy: [{ completed: "asc" }, { updatedAt: "desc" }],
        take: LIMIT,
        select: {
          id: true,
          title: true,
          priority: true,
          completed: true,
          dueDate: true,
          workspaceId: true,
        },
      }),
      prisma.tag.findMany({
        where: { ...inWorkspace, name: contains },
        orderBy: { name: "asc" },
        take: LIMIT,
        select: { id: true, name: true, color: true, workspaceId: true },
      }),
      prisma.workspace.findMany({
        where: { ...access, workspacename: contains },
        orderBy: { workspacename: "asc" },
        take: LIMIT,
        select: { id: true, workspacename: true },
      }),
    ]);

    return NextResponse.json({ tasks, tags, workspaces });
  } catch (error) {
    return serverError("SEARCH", error);
  }
}
