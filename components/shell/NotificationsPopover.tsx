"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, BellOff, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty } from "@/components/ui/empty";
import { Tooltip } from "@/components/ui/tooltip";
import { KindIcon } from "@/components/notifications/kind";
import { useNotifications } from "@/lib/hooks/queries";
import { useMarkAllRead, useMarkRead } from "@/lib/hooks/notifications";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export function NotificationsPopover() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const { data, isLoading, isError } = useNotifications();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();

  const unread = data?.filter((n) => !n.read).length ?? 0;
  const items = (tab === "unread" ? data?.filter((n) => !n.read) : data)?.slice(0, 20) ?? [];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip label="Notifications">
        <PopoverTrigger asChild>
          <button
            aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
            className="press relative flex size-9 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-ink"
          >
            <Bell className="size-[1.125rem]" aria-hidden />
            {unread > 0 && (
              <span className="absolute end-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[0.625rem] font-semibold leading-4 tnum text-on-accent ring-2 ring-page">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent className="w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden p-0">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="font-display text-lead font-semibold">Notifications</h2>
          <Button
            variant="ghost"
            size="sm"
            disabled={unread === 0 || markAll.isPending}
            onClick={() => markAll.mutate()}
          >
            <CheckCheck aria-hidden /> Mark all read
          </Button>
        </div>
        <div className="border-b border-line px-4 py-2">
          <Segmented
            label="Filter notifications"
            value={tab}
            onChange={setTab}
            options={[
              { value: "all", label: "All" },
              { value: "unread", label: unread ? `Unread (${unread})` : "Unread" },
            ]}
          />
        </div>

        <div className="scroll-thin max-h-[22rem] overflow-y-auto">
          {isLoading ? (
            <div className="space-y-3 p-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="size-8 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-2/3" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : isError ? (
            <p role="alert" className="p-4 text-caption text-danger-ink">Couldn&apos;t load notifications.</p>
          ) : items.length === 0 ? (
            <Empty
              icon={<BellOff />}
              title={tab === "unread" ? "You're all caught up" : "No notifications yet"}
              body={tab === "unread" ? "Nothing new since you last looked." : "Task, team and reminder updates will show up here."}
            />
          ) : (
            <ul>
              {items.map((n) => (
                <li key={n.id} className="border-b border-line last:border-0">
                  <button
                    onClick={() => {
                      if (!n.read) markRead.mutate({ id: n.id, read: true });
                      setOpen(false);
                      if (n.href) router.push(n.href);
                    }}
                    className={cn(
                      "flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-surface-2",
                      !n.read && "bg-accent-soft/40",
                    )}
                  >
                    <KindIcon kind={n.kind} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className={cn("text-body", n.read ? "text-ink-2" : "font-medium text-ink")}>{n.title}</span>
                        {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-caption text-muted">{n.body}</span>
                      <span className="mt-1 block text-micro text-faint">{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-line p-2">
          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="press flex h-9 items-center justify-center rounded-control text-caption font-medium text-accent-ink hover:bg-accent-soft"
          >
            View all notifications
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
