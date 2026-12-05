import { prisma } from "@/lib/prisma/prisma";

export type NotificationKind = "info" | "task" | "reminder" | "team" | "system";

export type NotificationInput = {
  userId: string;
  title: string;
  body: string;
  kind?: NotificationKind;
  /** Must be an in-app path such as `/tasks/<id>`. */
  href?: string | null;
};

/** In-app links only: a leading "/" but never "//" or a scheme. */
export const isSafeHref = (href: string) =>
  /^\/(?!\/)[^\s\\]*$/.test(href) && href.length <= 500;

/**
 * Creates notifications without ever failing the request that caused them.
 */
export async function notify(items: NotificationInput | NotificationInput[]) {
  const list = (Array.isArray(items) ? items : [items]).filter(
    (n) => !n.href || isSafeHref(n.href),
  );
  if (list.length === 0) return;
  try {
    await prisma.notification.createMany({
      data: list.map((n) => ({
        userId: n.userId,
        title: n.title,
        body: n.body,
        kind: n.kind ?? "info",
        href: n.href ?? null,
      })),
    });
  } catch (error) {
    console.error("[notify]", error);
  }
}

export const notificationSelect = {
  id: true,
  title: true,
  body: true,
  kind: true,
  href: true,
  read: true,
  createdAt: true,
} as const;
