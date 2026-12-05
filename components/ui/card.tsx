import * as React from "react";
import { cn } from "@/lib/utils";

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLElement>) => (
  <section className={cn("rounded-card border border-line bg-surface shadow-card", className)} {...p} />
);

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex items-start justify-between gap-3 px-5 pt-4", className)}>
      <div className="min-w-0">
        <h2 className="font-display text-lead font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-caption text-muted">{description}</p>}
      </div>
      {action}
    </header>
  );
}

export const CardBody = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("px-5 pb-5 pt-4", className)} {...p} />
);
