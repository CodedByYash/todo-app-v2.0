import { NextResponse } from "next/server";
import getUser from "@/lib/getUser";
import { canAccessWorkspace } from "@/lib/auth-guards";
import { badRequest, forbidden, serverError, unauthorized } from "@/lib/api";
import { parseTzOffset } from "@/lib/dates";
import { computeInsights } from "@/lib/insights";
import { z } from "zod";

const querySchema = z.object({
  workspaceId: z.uuid().optional(),
  days: z.coerce.number().int().min(7).max(90).default(30),
});

/** GET /api/insights?workspaceId&days=30&tzOffset */
export async function GET(request: Request) {
  try {
    const user = await getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const query = querySchema.safeParse({
      workspaceId: searchParams.get("workspaceId") ?? undefined,
      days: searchParams.get("days") ?? undefined,
    });
    if (!query.success) return badRequest(query.error);
    const tz = parseTzOffset(searchParams.get("tzOffset"));
    if (tz === null) return badRequest("Invalid tzOffset");

    const { workspaceId, days } = query.data;
    if (workspaceId && !(await canAccessWorkspace(user.id, workspaceId))) {
      return forbidden("Invalid or inaccessible workspace");
    }

    return NextResponse.json(
      await computeInsights({ userId: user.id, workspaceId, days, tz }),
    );
  } catch (error) {
    return serverError("GET_INSIGHTS", error);
  }
}
