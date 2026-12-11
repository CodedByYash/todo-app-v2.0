"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Check, ChevronsUpDown, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/dropdown";
import { Tooltip } from "@/components/ui/tooltip";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useTaskDialog } from "@/components/tasks/TaskDialog";
import { useNotifications } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";
import { MORE_NAV, PLAN_NAV, TEAM_NAV, type NavItem } from "./nav";

export function Wordmark({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 rounded-control px-1 py-1" aria-label="Taskito home">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[0.625rem] bg-accent text-on-accent">
        <Check className="size-[1.1rem]" strokeWidth={3} aria-hidden />
      </span>
      <span
        className={cn(
          "font-display text-title font-semibold tracking-tight text-ink transition-opacity duration-150",
          collapsed && "pointer-events-none w-0 opacity-0",
        )}
      >
        Taskito
      </span>
    </Link>
  );
}

function WorkspaceSwitcher({ collapsed }: { collapsed: boolean }) {
  const { workspaces, selectedWorkspace, setSelectedWorkspace } = useWorkspace();
  const current = workspaces.find((w) => w.id === selectedWorkspace);
  const initial = (current?.workspacename ?? "W").slice(0, 1).toUpperCase();

  return (
    <Menu>
      <Tooltip label={current?.workspacename ?? "Workspace"} side="right">
        <MenuTrigger asChild>
          <button
            className={cn(
              "press flex w-full items-center gap-2.5 rounded-control border border-line bg-surface p-1.5 text-start hover:bg-surface-2",
              collapsed && "justify-center",
            )}
            aria-label="Switch workspace"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-[0.5rem] bg-surface-3 text-caption font-semibold text-ink-2">
              {initial}
            </span>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-caption font-medium text-ink">
                    {current?.workspacename ?? "Loading…"}
                  </span>
                  <span className="block text-micro text-muted">
                    {current?.type === "PROFESSIONAL" ? "Team" : "Personal"}
                  </span>
                </span>
                <ChevronsUpDown className="me-1 size-4 shrink-0 text-faint" aria-hidden />
              </>
            )}
          </button>
        </MenuTrigger>
      </Tooltip>
      <MenuContent align="start" className="w-64">
        <MenuLabel>Workspaces</MenuLabel>
        {workspaces.map((w) => (
          <MenuItem key={w.id} onSelect={() => void setSelectedWorkspace(w.id)}>
            <span className="flex size-6 items-center justify-center rounded-md bg-surface-3 text-micro font-semibold text-ink-2">
              {w.workspacename.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1 truncate">{w.workspacename}</span>
            {w.id === selectedWorkspace && <Check className="text-accent" aria-hidden />}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem asChild>
          <Link href="/workspace">Manage workspaces</Link>
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

function NavLink({
  item,
  collapsed,
  active,
  badge,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  active: boolean;
  badge?: number;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Tooltip label={item.label} side="right">
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "press relative flex h-9 items-center gap-3 rounded-control px-2.5 text-body font-medium",
          collapsed && "justify-center px-0",
          active ? "text-accent-ink" : "text-muted hover:bg-surface-2 hover:text-ink",
        )}
      >
        {active && (
          <motion.span
            layoutId="nav-active"
            className="absolute inset-0 rounded-control bg-accent-soft"
            transition={{ type: "spring", duration: 0.35, bounce: 0.1 }}
          />
        )}
        <Icon className="relative size-[1.125rem] shrink-0" aria-hidden />
        {!collapsed && <span className="relative truncate">{item.label}</span>}
        {!!badge && badge > 0 && (
          <span
            className={cn(
              "relative ms-auto rounded-full bg-accent px-1.5 text-micro font-semibold tnum text-on-accent",
              collapsed && "absolute end-1.5 top-1 ms-0 size-2 p-0 text-[0]",
            )}
            aria-label={`${badge} unread`}
          >
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </Link>
    </Tooltip>
  );
}

function Group({ label, collapsed, children }: { label: string; collapsed: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-0.5">
      {!collapsed && <p className="px-2.5 pb-1 text-micro font-medium text-faint">{label}</p>}
      {collapsed && <div className="mx-3 mb-1 h-px bg-line" aria-hidden />}
      {children}
    </div>
  );
}

export function SidebarContent({
  collapsed,
  onToggle,
  onNavigate,
}: {
  collapsed: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { openNew } = useTaskDialog();
  const { data: notifications } = useNotifications();
  const unread = notifications?.filter((n) => !n.read).length ?? 0;
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const render = (items: NavItem[]) =>
    items.map((item) => (
      <NavLink
        key={item.href}
        item={item}
        collapsed={collapsed}
        active={isActive(item.href)}
        badge={item.href === "/notifications" ? unread : undefined}
        onNavigate={onNavigate}
      />
    ));

  return (
    <div className="flex h-full flex-col gap-4 p-3">
      <div className="flex h-10 items-center justify-between">
        <Wordmark collapsed={collapsed} />
      </div>

      <WorkspaceSwitcher collapsed={collapsed} />

      {collapsed ? (
        <Tooltip label="New task" shortcut="N" side="right">
          <Button variant="primary" size="icon" className="mx-auto" onClick={() => { onNavigate?.(); openNew(); }} aria-label="New task">
            <Plus aria-hidden />
          </Button>
        </Tooltip>
      ) : (
        <Button variant="primary" className="w-full justify-start" onClick={() => { onNavigate?.(); openNew(); }}>
          <Plus aria-hidden /> New task
          <span className="ms-auto font-mono text-micro opacity-70">N</span>
        </Button>
      )}

      <nav aria-label="Main" className="scroll-thin -mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1">
        <Group label="Plan" collapsed={collapsed}>{render(PLAN_NAV)}</Group>
        <Group label="Collaborate" collapsed={collapsed}>{render(TEAM_NAV)}</Group>
        <Group label="More" collapsed={collapsed}>{render(MORE_NAV)}</Group>
      </nav>

      {onToggle && (
        <Tooltip label={collapsed ? "Expand sidebar" : "Collapse sidebar"} shortcut="[" side="right">
          <button
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className={cn(
              "press flex h-9 items-center gap-3 rounded-control px-2.5 text-body font-medium text-muted hover:bg-surface-2 hover:text-ink",
              collapsed && "justify-center px-0",
            )}
          >
            {collapsed ? <PanelLeftOpen className="size-[1.125rem]" aria-hidden /> : <PanelLeftClose className="size-[1.125rem]" aria-hidden />}
            {!collapsed && "Collapse"}
          </button>
        </Tooltip>
      )}
    </div>
  );
}
