"use client";

import { useEffect, useState } from "react";
import { Menu as MenuIcon, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/empty";
import { Tooltip } from "@/components/ui/tooltip";
import { useTaskDialog } from "@/components/tasks/TaskDialog";
import { AvatarMenu } from "./AvatarMenu";
import { NotificationsPopover } from "./NotificationsPopover";
import { modKey } from "./ShortcutsDialog";

export function Topbar({
  onOpenSearch,
  onOpenMenu,
  onShowShortcuts,
}: {
  onOpenSearch: () => void;
  onOpenMenu: () => void;
  onShowShortcuts: () => void;
}) {
  const { openNew } = useTaskDialog();
  const [mod, setMod] = useState("Ctrl");
  useEffect(() => setMod(modKey()), []);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-page/85 px-3 backdrop-blur-md sm:gap-3 sm:px-6">
      <button
        onClick={onOpenMenu}
        aria-label="Open menu"
        className="press flex size-9 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-ink lg:hidden"
      >
        <MenuIcon className="size-5" aria-hidden />
      </button>

      <button
        onClick={onOpenSearch}
        className="press flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-control border border-line bg-surface px-3 text-start text-body text-muted hover:border-line-strong sm:max-w-md"
        aria-label="Search"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate">Search tasks, tags, pages…</span>
        <span className="hidden items-center gap-1 sm:flex">
          <Kbd>{mod}</Kbd>
          <Kbd>F</Kbd>
        </span>
      </button>

      <div className="ms-auto flex items-center gap-1.5 sm:gap-2">
        <Tooltip label="New task" shortcut="N">
          <Button variant="primary" size="sm" onClick={() => openNew()} className="hidden sm:inline-flex">
            <Plus aria-hidden /> New task
          </Button>
        </Tooltip>
        <Button variant="primary" size="icon-sm" onClick={() => openNew()} aria-label="New task" className="sm:hidden">
          <Plus aria-hidden />
        </Button>
        <NotificationsPopover />
        <AvatarMenu onShowShortcuts={onShowShortcuts} />
      </div>
    </header>
  );
}
