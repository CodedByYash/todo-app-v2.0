"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BellOff, CheckCheck, Circle, CircleDot, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { KindIcon, kindLabel } from "@/components/notifications/kind";
import { useNotifications } from "@/lib/hooks/queries";
import { useClearNotifications, useDeleteNotification, useMarkAllRead, useMarkRead } from "@/lib/hooks/notifications";
import { diffDays, timeAgo } from "@/lib/format";
import type { AppNotification, NotificationKind } from "@/lib/types";
import { cn } from "@/lib/utils";

type Filter = "all" | "unread" | NotificationKind;
const KINDS: NotificationKind[] = ["task", "reminder", "team", "info", "system"];

function dayGroup(iso: string) {
  const d = diffDays(new Date(), new Date(iso));
  return d <= 0 ? "Today" : d === 1 ? "Yesterday" : d < 7 ? "This week" : "Earlier";
}

export default function NotificationsPage() {
  const router = useRouter();
  const { data, isLoading, isError, refetch } = useNotifications();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const remove = useDeleteNotification();
  const clear = useClearNotifications();
  const [filter, setFilter] = useState<Filter>("all");

  const all = useMemo(() => data ?? [], [data]);
  const unread = all.filter((n) => !n.read).length;
  const counts = useMemo(
    () => Object.fromEntries(KINDS.map((k) => [k, all.filter((n) => n.kind === k).length])) as Record<NotificationKind, number>,
    [all],
  );

  const visible = all.filter((n) => (filter === "all" ? true : filter === "unread" ? !n.read : n.kind === filter));
  const groups = useMemo(() => {
    const map = new Map<string, AppNotification[]>();
    visible.forEach((n) => map.set(dayGroup(n.createdAt), [...(map.get(dayGroup(n.createdAt)) ?? []), n]));
    return ["Today", "Yesterday", "This week", "Earlier"].filter((g) => map.has(g)).map((g) => [g, map.get(g)!] as const);
  }, [visible]);

  const tabs: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "All", count: all.length },
    { value: "unread", label: "Unread", count: unread },
    ...KINDS.filter((k) => counts[k] > 0).map((k) => ({ value: k as Filter, label: kindLabel(k), count: counts[k] })),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description={unread ? `${unread} unread of ${all.length}.` : "You're all caught up."}
        actions={
          <>
            <Button variant="secondary" disabled={!unread || markAll.isPending} onClick={() => markAll.mutate()}>
              <CheckCheck aria-hidden /> Mark all read
            </Button>
            <Button
              variant="secondary"
              disabled={!all.length || clear.isPending}
              onClick={() => {
                if (window.confirm("Delete all notifications? This can't be undone.")) {
                  clear.mutate(undefined, { onSuccess: () => toast.success("Notifications cleared") });
                }
              }}
            >
              <Trash2 aria-hidden /> Clear all
            </Button>
          </>
        }
      />

      <div className="scroll-thin -mx-1 overflow-x-auto px-1">
        <div role="tablist" aria-label="Filter notifications" className="flex w-max gap-1.5">
          {tabs.map((t) => {
            const active = filter === t.value;
            return (
              <button
                key={t.value}
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(t.value)}
                className={cn(
                  "press inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-caption font-medium",
                  active ? "border-accent bg-accent-soft text-accent-ink" : "border-line-strong bg-surface text-ink-2 hover:bg-surface-2",
                )}
              >
                {t.label}
                <span className="tnum text-muted">{t.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <Card className="space-y-4 p-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}</Card>
      ) : isError ? (
        <Card className="p-6 text-body text-danger-ink" role="alert">
          Couldn&apos;t load notifications. <button className="font-medium underline" onClick={() => refetch()}>Try again</button>
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <Empty
            icon={<BellOff />}
            title={filter === "unread" ? "No unread notifications" : "Nothing here"}
            body="Task, reminder and team updates will collect in this list."
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {groups.map(([group, items]) => (
            <section key={group} aria-label={group}>
              <h2 className="mb-2 font-sans text-micro font-medium text-muted">{group}</h2>
              <Card className="overflow-hidden">
                <ul className="divide-y divide-line">
                  {items.map((n) => (
                    <li key={n.id} className={cn("group flex items-start gap-3 px-4 py-3.5", !n.read && "bg-accent-soft/40")}>
                      <KindIcon kind={n.kind} className="mt-0.5" />
                      <button
                        className="min-w-0 flex-1 text-start"
                        onClick={() => {
                          if (!n.read) markRead.mutate({ id: n.id, read: true });
                          if (n.href) router.push(n.href);
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <span className={cn("text-body", n.read ? "text-ink-2" : "font-medium text-ink")}>{n.title}</span>
                          {!n.read && <span className="size-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
                        </span>
                        <span className="mt-0.5 block text-caption text-muted">{n.body}</span>
                        <span className="mt-1 flex items-center gap-2 text-micro text-faint">
                          {kindLabel(n.kind)} · {timeAgo(n.createdAt)}
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                        <Tooltip label={n.read ? "Mark as unread" : "Mark as read"}>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={n.read ? "Mark as unread" : "Mark as read"}
                            onClick={() => markRead.mutate({ id: n.id, read: !n.read })}
                          >
                            {n.read ? <Circle aria-hidden /> : <CircleDot aria-hidden />}
                          </Button>
                        </Tooltip>
                        <Tooltip label="Delete">
                          <Button variant="ghost" size="icon-sm" aria-label="Delete notification" onClick={() => remove.mutate(n.id)}>
                            <Trash2 aria-hidden />
                          </Button>
                        </Tooltip>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
