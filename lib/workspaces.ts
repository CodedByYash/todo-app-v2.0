import type { Prisma } from "@/generated/prisma/client";

/** Prisma `where` matching workspaces the user owns or belongs to. */
export const accessibleWorkspaceWhere = (
  userId: string,
): Prisma.WorkspaceWhereInput => ({
  OR: [{ ownerId: userId }, { members: { some: { userId } } }],
});
