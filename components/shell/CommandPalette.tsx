"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { CornerDownLeft, FolderKanban, ListChecks, Moon, Plus, Search, Tag as TagIcon } from "lucide-react";
import { Kbd } from "@/components/ui/empty";
import { PRIORITY_DOT } from "@/components/ui/badge";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useTaskDialog } from "@/components/tasks/TaskDialog";
import { useSearch } from "@/lib/hooks/queries";
import { formatDue } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ALL_NAV } from "./nav";

const itemClass =
  "flex cursor-pointer items-center gap-3 rounded-control px-3 py-2.5 text-body text-ink-2 data-[selected=true]:bg-accent-soft data-[selected=true]:text-accent-ink [&_svg]:size-4 [&_svg]:shrink-0";
const headingClass =
  "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:text-micro [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted";

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const { openNew, openTask } = useTaskDialog();
  const { mode, setMode, resolved } = useTheme();
  const { setSelectedWorkspace } = useWorkspace();
  const [q, setQ] = useState("");
  const search = useSearch(q);

  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const term = q.trim().toLowerCase();
  const pages = useMemo(
    () =>
      ALL_NAV.filter((n) => !term || `${n.label} ${n.keywords ?? ""}`.toLowerCase().includes(term)),
    [term],
  );
  const run = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  const actions = [
    { label: "New task", icon: Plus, run: () => openNew(), keywords: "add create" },
    {
      label: resolved === "dark" ? "Switch to light theme" : "Switch to dark theme",
      icon: Moon,
      run: () => setMode(resolved === "dark" ? "light" : "dark"),
      keywords: "theme dark light mode",
    },
    ...(mode !== "system"
      ? [{ label: "Use system theme", icon: Moon, run: () => setMode("system"), keywords: "theme system" }]
      : []),
  ].filter((a) => !term || `${a.label} ${a.keywords}`.toLowerCase().includes(term));

  const data = term ? search.data : undefined;

  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label="Search Taskito"
      shouldFilter={false}
      loop
      overlayClassName="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0 duration-150"
      contentClassName="fixed left-1/2 top-[14vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-card border border-line bg-surface shadow-pop outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98] duration-150"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search className="size-4 shrink-0 text-muted" aria-hidden />
        <Command.Input
          value={q}
          onValueChange={setQ}
          placeholder="Search tasks, tags, pages, actions…"
          className="h-14 w-full bg-transparent text-body text-ink outline-none placeholder:text-faint"
        />
        <Kbd>Esc</Kbd>
      </div>
      <Command.List className={cn("scroll-thin max-h-[min(24rem,60dvh)] overflow-y-auto p-2", headingClass)}>
        {term && !search.isFetching && !pages.length && !actions.length && !data?.tasks.length && !data?.tags.length && !data?.workspaces.length && (
          <p className="px-3 py-8 text-center text-body text-muted">No results for “{q.trim()}”.</p>
        )}

        {data && data.tasks.length > 0 && (
          <Command.Group heading="Tasks">
            {data.tasks.map((t) => (
              <Command.Item key={t.id} value={`task-${t.id}`} onSelect={() => run(() => openTask(t.id))} className={itemClass}>
                <span className={cn("size-2 shrink-0 rounded-full", PRIORITY_DOT[t.priority])} aria-hidden />
                <span className={cn("min-w-0 flex-1 truncate", t.completed && "line-through opacity-60")}>{t.title}</span>
                <span className="text-micro text-muted">{t.completed ? "Done" : formatDue(t.dueDate)}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {data && data.tags.length > 0 && (
          <Command.Group heading="Tags">
            {data.tags.map((t) => (
              <Command.Item key={t.id} value={`tag-${t.id}`} onSelect={() => run(() => router.push(`/tasks?tag=${t.id}`))} className={itemClass}>
                <TagIcon aria-hidden style={{ color: t.color }} />
                <span className="truncate">{t.name}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {data && data.workspaces.length > 0 && (
          <Command.Group heading="Workspaces">
            {data.workspaces.map((w) => (
              <Command.Item key={w.id} value={`ws-${w.id}`} onSelect={() => run(() => { void setSelectedWorkspace(w.id); router.push("/dashboard"); })} className={itemClass}>
                <FolderKanban aria-hidden />
                <span className="truncate">Switch to {w.workspacename}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {actions.length > 0 && (
          <Command.Group heading="Actions">
            {actions.map((a) => (
              <Command.Item key={a.label} value={`action-${a.label}`} onSelect={() => run(a.run)} className={itemClass}>
                <a.icon aria-hidden /> {a.label}
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {pages.length > 0 && (
          <Command.Group heading="Go to">
            {pages.map((p) => (
              <Command.Item key={p.href} value={`page-${p.href}`} onSelect={() => run(() => router.push(p.href))} className={itemClass}>
                <p.icon aria-hidden /> {p.label}
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {term && search.isFetching && <p className="px-3 py-3 text-caption text-muted">Searching…</p>}
      </Command.List>
      <div className="flex items-center gap-4 border-t border-line bg-surface-2/60 px-4 py-2 text-micro text-muted">
        <span className="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> Navigate</span>
        <span className="flex items-center gap-1.5"><Kbd><CornerDownLeft className="size-3" aria-hidden /></Kbd> Open</span>
        <span className="ms-auto flex items-center gap-1.5"><ListChecks className="size-3" aria-hidden /> Searches the current workspace</span>
      </div>
    </Command.Dialog>
  );
}
