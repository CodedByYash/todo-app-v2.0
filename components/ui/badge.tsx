import { cn } from "@/lib/utils";
import { priorityLabel, type Priority } from "@/lib/types";

const PRIORITY_STYLES: Record<Priority, string> = {
  high: "bg-danger-soft text-danger-ink",
  medium: "bg-warning-soft text-warning-ink",
  low: "bg-sky-soft text-sky-ink",
  no_priority: "bg-surface-2 text-muted",
};

export const PRIORITY_DOT: Record<Priority, string> = {
  high: "bg-p-high",
  medium: "bg-p-medium",
  low: "bg-p-low",
  no_priority: "bg-p-none",
};

export function PriorityPill({ priority, className }: { priority: Priority; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-micro font-medium",
        PRIORITY_STYLES[priority],
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", PRIORITY_DOT[priority])} aria-hidden />
      {priorityLabel(priority)}
    </span>
  );
}

export function TagChip({ name, color, className }: { name: string; color: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-32 items-center gap-1.5 truncate rounded-full border border-line bg-surface px-2 py-0.5 text-micro font-medium text-ink-2",
        className,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      <span className="truncate">{name}</span>
    </span>
  );
}

export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: "neutral" | "accent" | "success" | "warning" | "danger";
  className?: string;
  children: React.ReactNode;
}) {
  const tones = {
    neutral: "bg-surface-2 text-muted",
    accent: "bg-accent-soft text-accent-ink",
    success: "bg-success-soft text-success-ink",
    warning: "bg-warning-soft text-warning-ink",
    danger: "bg-danger-soft text-danger-ink",
  } as const;
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-micro font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}
