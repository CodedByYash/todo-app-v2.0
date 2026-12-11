import { prisma } from "@/lib/prisma/prisma";
import getUser from "@/lib/getUser";
import { canAccessWorkspace } from "@/lib/auth-guards";
import { badRequest, forbidden, serverError, unauthorized } from "@/lib/api";
import { scopeWhere } from "@/lib/insights";
import { toCsv } from "@/lib/csv";
import { z } from "zod";

const querySchema = z.object({
  format: z.enum(["json", "csv"]).default("json"),
  workspaceId: z.uuid().optional(),
});

/** GET /api/export?format=json|csv&workspaceId — download the caller's tasks. */
export async function GET(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const query = querySchema.safeParse({
      format: searchParams.get("format") ?? undefined,
      workspaceId: searchParams.get("workspaceId") ?? undefined,
    });
    if (!query.success) return badRequest(query.error);
    const { format, workspaceId } = query.data;

    if (workspaceId && !(await canAccessWorkspace(user.id, workspaceId))) {
      return forbidden("Invalid or inaccessible workspace");
    }

    const rows = await prisma.task.findMany({
      where: scopeWhere(user.id, workspaceId),
      orderBy: { createdAt: "asc" },
      take: 10_000,
      select: {
        title: true,
        description: true,
        priority: true,
        dueDate: true,
        completed: true,
        completedAt: true,
        tags: { select: { name: true }, orderBy: { name: "asc" } },
      },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    const headers = (type: string, ext: string) => ({
      "Content-Type": `${type}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="taskito-export-${stamp}.${ext}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });

    if (format === "csv") {
      const body = toCsv(
        ["title", "description", "priority", "dueDate", "completed", "tags"],
        rows.map((t) => [
          t.title,
          t.description ?? "",
          t.priority,
          t.dueDate?.toISOString() ?? "",
          String(t.completed),
          t.tags.map((g) => g.name).join(";"),
        ]),
      );
      return new Response(body, { headers: headers("text/csv", "csv") });
    }

    const body = JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        tasks: rows.map((t) => ({
          title: t.title,
          description: t.description,
          priority: t.priority,
          dueDate: t.dueDate?.toISOString() ?? null,
          completed: t.completed,
          completedAt: t.completedAt?.toISOString() ?? null,
          tags: t.tags.map((g) => g.name),
        })),
      },
      null,
      2,
    );
    return new Response(body, { headers: headers("application/json", "json") });
  } catch (error) {
    return serverError("EXPORT", error);
  }
}
