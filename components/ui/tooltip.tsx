"use client";

import * as React from "react";
import * as T from "@radix-ui/react-tooltip";

/** Wrap the app once; tooltips then open instantly after the first one. */
export const TooltipProvider = ({ children }: { children: React.ReactNode }) => (
  <T.Provider delayDuration={400} skipDelayDuration={300}>
    {children}
  </T.Provider>
);

export function Tooltip({
  label,
  shortcut,
  side = "bottom",
  children,
}: {
  label: string;
  shortcut?: string;
  side?: "top" | "right" | "bottom" | "left";
  children: React.ReactNode;
}) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={8}
          className="z-[60] flex items-center gap-2 rounded-control bg-ink px-2.5 py-1.5 text-micro font-medium text-page shadow-pop data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95 duration-100"
        >
          {label}
          {shortcut && <kbd className="font-mono text-[0.6875rem] opacity-70">{shortcut}</kbd>}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
