"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import * as D from "@radix-ui/react-dialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TaskDialogProvider, useTaskDialog } from "@/components/tasks/TaskDialog";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./CommandPalette";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { SidebarContent } from "./Sidebar";
import { Topbar } from "./Topbar";

const STORAGE_KEY = "taskito-sidebar";

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { openNew } = useTaskDialog();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(STORAGE_KEY) === "collapsed");
    } catch {
      /* storage unavailable */
    }
  }, []);

  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(STORAGE_KEY, c ? "expanded" : "collapsed");
      } catch {
        /* ignore */
      }
      return !c;
    });

  useEffect(() => setMobileOpen(false), [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && (e.key === "f" || e.key === "k")) {
        e.preventDefault(); // keep the browser's find bar from opening
        setSearchOpen(true);
        return;
      }
      if (mod || e.altKey || isTyping(e.target)) return;
      if (e.key === "n") {
        e.preventDefault();
        openNew();
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (e.key === "[") {
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openNew]);

  return (
    <div className="flex h-dvh overflow-hidden bg-page">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[70] focus:rounded-control focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent"
      >
        Skip to content
      </a>

      <aside
        className={cn(
          "hidden shrink-0 border-e border-line bg-surface transition-[width] duration-300 ease-drawer lg:block",
          collapsed ? "w-[4.5rem]" : "w-64",
        )}
      >
        <SidebarContent collapsed={collapsed} onToggle={toggle} />
      </aside>

      <D.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-50 bg-ink/40 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 duration-200 lg:hidden" />
          <D.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 start-0 z-50 w-72 max-w-[85vw] border-e border-line bg-surface shadow-pop outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left duration-300 ease-drawer lg:hidden"
          >
            <D.Title className="sr-only">Navigation</D.Title>
            <SidebarContent collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </D.Content>
        </D.Portal>
      </D.Root>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          onOpenSearch={() => setSearchOpen(true)}
          onOpenMenu={() => setMobileOpen(true)}
          onShowShortcuts={() => setShortcutsOpen(true)}
        />
        <main id="main" tabIndex={-1} className="scroll-thin min-h-0 flex-1 overflow-y-auto outline-none">
          <div className="mx-auto w-full max-w-[88rem] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
        </main>
      </div>

      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      <TaskDialogProvider>
        <Shell>{children}</Shell>
      </TaskDialogProvider>
    </TooltipProvider>
  );
}
