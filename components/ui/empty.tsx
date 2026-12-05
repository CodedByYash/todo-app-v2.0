import { cn } from "@/lib/utils";

export function Empty({
  icon,
  title,
  body,
  action,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  body?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center", className)}>
      <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent-ink [&_svg]:size-5">
        {icon}
      </span>
      <p className="font-display text-lead font-semibold text-ink">{title}</p>
      {body && <p className="mt-1 max-w-xs text-caption text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const Kbd = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <kbd className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-[0.375rem] border border-line-strong bg-surface-2 px-1 font-mono text-[0.6875rem] font-medium text-muted", className)}>
    {children}
  </kbd>
);
