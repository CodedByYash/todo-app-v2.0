"use client";

import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/** Round task checkbox. The tick draws in; reduced motion skips it (global CSS). */
export function Check({
  checked,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={cn(
        "press relative flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] before:absolute before:-inset-2.5 before:content-['']",
        checked ? "border-accent bg-accent" : "border-line-strong bg-surface hover:border-accent",
        className,
      )}
    >
      <svg viewBox="0 0 16 16" className="size-3 text-on-accent" fill="none" aria-hidden>
        <motion.path
          d="m3.5 8.5 3 3 6-6.5"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
        />
      </svg>
    </button>
  );
}
