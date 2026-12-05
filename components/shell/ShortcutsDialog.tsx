"use client";

import { Dialog, DialogBody, DialogContent } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/empty";

export const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const modKey = () => (isMac() ? "⌘" : "Ctrl");

const rows = (mod: string): [string, string[]][] => [
  ["Search everything", [mod, "F"]],
  ["Search (alternative)", [mod, "K"]],
  ["New task", ["N"]],
  ["Collapse or expand sidebar", ["["]],
  ["Save in the task form", [mod, "↵"]],
  ["Show this list", ["?"]],
  ["Close any panel", ["Esc"]],
];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const mod = modKey();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Keyboard shortcuts" description="Work without leaving the keyboard." className="max-w-md">
        <DialogBody>
          <ul className="divide-y divide-line">
            {rows(mod).map(([label, keys]) => (
              <li key={label} className="flex items-center justify-between py-2.5 text-body text-ink-2">
                {label}
                <span className="flex gap-1">{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>
              </li>
            ))}
          </ul>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
