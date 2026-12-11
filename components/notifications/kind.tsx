import { AlarmClock, Cog, Info, ListChecks, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NotificationKind } from "@/lib/types";

const META: Record<NotificationKind, { icon: typeof Info; tone: string; label: string }> = {
  info: { icon: Info, tone: "bg-sky-soft text-sky-ink", label: "Info" },
  task: { icon: ListChecks, tone: "bg-success-soft text-success-ink", label: "Task" },
  reminder: { icon: AlarmClock, tone: "bg-warning-soft text-warning-ink", label: "Reminder" },
  team: { icon: Users, tone: "bg-accent-soft text-accent-ink", label: "Team" },
  system: { icon: Cog, tone: "bg-surface-3 text-ink-2", label: "System" },
};

export const kindLabel = (k: NotificationKind) => (META[k] ?? META.info).label;

export function KindIcon({ kind, className }: { kind: NotificationKind; className?: string }) {
  const { icon: Icon, tone } = META[kind] ?? META.info;
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", tone, className)}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}
