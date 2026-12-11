"use client";

import * as React from "react";
import * as M from "@radix-ui/react-dropdown-menu";
import { cn } from "@/lib/utils";

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;

export function MenuContent({
  className,
  align = "end",
  sideOffset = 8,
  ...props
}: React.ComponentPropsWithoutRef<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content
        align={align}
        sideOffset={sideOffset}
        collisionPadding={12}
        className={cn(
          "z-50 min-w-56 origin-(--radix-dropdown-menu-content-transform-origin) rounded-card border border-line bg-surface p-1.5 text-ink shadow-pop outline-none",
          "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 duration-150",
          className,
        )}
        {...props}
      />
    </M.Portal>
  );
}

export function MenuItem({
  className,
  danger,
  ...props
}: React.ComponentPropsWithoutRef<typeof M.Item> & { danger?: boolean }) {
  return (
    <M.Item
      className={cn(
        "flex cursor-pointer select-none items-center gap-2.5 rounded-control px-2.5 py-2 text-body outline-none transition-colors [&_svg]:size-4 [&_svg]:shrink-0",
        danger
          ? "text-danger-ink data-[highlighted]:bg-danger-soft"
          : "text-ink-2 data-[highlighted]:bg-surface-2 data-[highlighted]:text-ink",
        className,
      )}
      {...props}
    />
  );
}

export const MenuSeparator = ({ className }: { className?: string }) => (
  <M.Separator className={cn("my-1.5 h-px bg-line", className)} />
);
export const MenuLabel = ({ children }: { children: React.ReactNode }) => (
  <M.Label className="px-2.5 pb-1 pt-1.5 text-micro font-medium text-muted">{children}</M.Label>
);
