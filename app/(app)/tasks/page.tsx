"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCheck, Columns3, ListFilter, Plus, Rows3, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { Input, Select } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { PRIORITY_DOT } from "@/components/ui/badge";
import { TaskList, TaskRow } from "@/components/tasks/TaskRow";
import { useTaskDialog } from "@/components/tasks/TaskDialog";
import { useTags, useTasks } from "@/lib/hooks/queries";
import { diffDays, plural } from "@/lib/format";
import { PRIORITIES, type Priority, type Task } from "@/lib/types";
import { cn } from "@/lib/utils";

type View = "open" | "today" | "upcoming" | "overdue" | "nodate" | "done";
type Sort = "due" | "priority" | "newest";

const VIEWS: { value: View; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "today", label: "Today" },
  { value: "upcoming", label: "Upcoming" },
  { value: "overdue", label: "Overdue" },
  { value: "nodate", label: "No date" },
  { value: "done", label: "Done" },
];

const RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2, no_priority: 3 };

function inView(t: Task, view: View, now: Date) {
  const d = t.dueDate ? diffDays(new Date(t.dueDate), now) : null;
  switch (view) {
    case "open": return !t.completed;
    case "done": return t.completed;
    case "today": return !t.completed && d === 0;
    case "upcoming": return !t.completed && d !== null && d > 0 && d <= 7;
    case "overdue": return !t.completed && d !== null && d < 0;
    case "nodate": return !t.completed && d === null;
  }
}

function bucket(t: Task, now: Date) {
  if (!t.dueDate) return "No date";
  const d = diffDays(new Date(t.dueDate), now);
  if (d < 0) return "Overdue";
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d <= 7) return "This week";
  return "Later";
}
const BUCKET_ORDER = ["Overdue", "Today", "Tomorrow", "This week", "Later", "No date"];

function TasksView() {
  const router = useRouter();
  const sp = useSearchParams();
  const { openNew } = useTaskDialog();
  const tasksQuery = useTasks({ status: "all", limit: 1000 });
  const tagsQuery = useTags();

  const view = (VIEWS.some((v) => v.value === sp.get("view")) ? sp.get("view") : "open") as View;
  const tag = sp.get("tag") ?? "";
  const [layout, setLayout] = useState<"list" | "board">("list");
  const [sort, setSort] = useState<Sort>("due");
  const [q, setQ] = useState("");
  const [priorities, setPriorities] = useState<Priority[]>([]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(sp.toString());
    if (value && !(key === "view" && value === "open")) next.set(key, value);
    else next.delete(key);
    router.replace(`/tasks${next.size ? `?${next}` : ""}`, { scroll: false });
  };

  const now = useMemo(() => new Date(), []);
  const all = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);

  const counts = useMemo(
    () => Object.fromEntries(VIEWS.map((v) => [v.value, all.filter((t) => inView(t, v.value, now)).length])) as Record<View, number>,
    [all, now],
  );

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = all.filter(
      (t) =>
        inView(t, view, now) &&
        (!priorities.length || priorities.includes(t.priority)) &&
        (!tag || t.tags.some((x) => x.id === tag)) &&
        (!needle || t.title.toLowerCase().includes(needle) || (t.description ?? "").toLowerCase().includes(needle)),
    );
    const byDue = (a: Task, b: Task) =>
      (a.dueDate ? new Date(a.dueDate).getTime() : Infinity) - (b.dueDate ? new Date(b.dueDate).getTime() : Infinity);
    return list.sort(
      sort === "priority"
        ? (a, b) => RANK[a.priority] - RANK[b.priority] || byDue(a, b)
        : sort === "newest"
          ? (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          : (a, b) => byDue(a, b) || RANK[a.priority] - RANK[b.priority],
    );
  }, [all, view, priorities, tag, q, sort, now]);

  const filtersActive = priorities.length > 0 || !!tag || !!q.trim();
  const grouped = sort === "due" && view !== "done";

  const sections = useMemo(() => {
    if (!grouped) return [["", visible] as const];
    const map = new Map<string, Task[]>();
    visible.forEach((t) => map.set(bucket(t, now), [...(map.get(bucket(t, now)) ?? []), t]));
    return BUCKET_ORDER.filter((b) => map.has(b)).map((b) => [b, map.get(b)!] as const);
  }, [visible, grouped, now]);

  const emptyCopy: Record<View, [string, string]> = {
    open: ["Nothing open", "Add a task to get going."],
    today: ["Nothing due today", "Enjoy it, or pull something forward from Upcoming."],
    upcoming: ["Nothing in the next 7 days", "Give a task a due date and it appears here."],
    overdue: ["Nothing overdue", "You're on top of it."],
    nodate: ["Everything has a date", "Undated tasks are listed here."],
    done: ["Nothing completed yet", "Finished tasks collect here."],
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tasks"
        description={tasksQuery.data ? `${plural(counts.open, "open task")}${counts.overdue ? `, ${counts.overdue} overdue` : ""}.` : "Everything on your plate in this workspace."}
        actions={
          <Button variant="primary" onClick={() => openNew()}>
            <Plus aria-hidden /> New task
          </Button>
        }
      />

      {/* views */}
      <div className="scroll-thin -mx-1 overflow-x-auto px-1">
        <div role="tablist" aria-label="Task views" className="flex w-max gap-1 border-b border-line">
          {VIEWS.map((v) => {
            const active = v.value === view;
            return (
              <button
                key={v.value}
                role="tab"
                aria-selected={active}
                onClick={() => setParam("view", v.value)}
                className={cn(
                  "relative flex h-10 items-center gap-2 px-3 text-body font-medium transition-colors",
                  active ? "text-accent-ink" : "text-muted hover:text-ink",
                )}
              >
                {v.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-micro tnum",
                    active ? "bg-accent-soft text-accent-ink" : "bg-surface-2 text-muted",
                    v.value === "overdue" && counts.overdue > 0 && !active && "bg-danger-soft text-danger-ink",
                  )}
                >
                  {tasksQuery.data ? counts[v.value] : "–"}
                </span>
                {active && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter tasks" aria-label="Filter tasks" className="ps-9" />
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Filter by priority">
          {PRIORITIES.map((p) => {
            const on = priorities.includes(p.value);
            return (
              <button
                key={p.value}
                aria-pressed={on}
                onClick={() => setPriorities((s) => (on ? s.filter((x) => x !== p.value) : [...s, p.value]))}
                className={cn(
                  "press inline-flex h-9 items-center gap-1.5 rounded-control border px-2.5 text-caption font-medium",
                  on ? "border-accent bg-accent-soft text-accent-ink" : "border-line-strong bg-surface text-ink-2 hover:bg-surface-2",
                )}
              >
                <span className={cn("size-2 rounded-full", PRIORITY_DOT[p.value])} aria-hidden />
                {p.label}
              </button>
            );
          })}
        </div>
        <Select value={tag} onChange={(e) => setParam("tag", e.target.value)} aria-label="Filter by tag" className="h-9 w-36">
          <option value="">All tags</option>
          {tagsQuery.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort tasks" className="h-9 w-36">
          <option value="due">Sort: Due date</option>
          <option value="priority">Sort: Priority</option>
          <option value="newest">Sort: Newest</option>
        </Select>
        {filtersActive && (
          <Button variant="ghost" size="sm" onClick={() => { setPriorities([]); setQ(""); setParam("tag", ""); }}>
            <X aria-hidden /> Clear filters
          </Button>
        )}
        <Segmented
          className="ms-auto"
          label="Layout"
          value={layout}
          onChange={setLayout}
          options={[
            { value: "list", label: <Rows3 className="size-4" aria-hidden />, ariaLabel: "List layout" },
            { value: "board", label: <Columns3 className="size-4" aria-hidden />, ariaLabel: "Board layout" },
          ]}
        />
      </div>

      {tasksQuery.isLoading ? (
        <Card className="space-y-3 p-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11" />)}</Card>
      ) : tasksQuery.isError ? (
        <Card className="p-6 text-body text-danger-ink" role="alert">
          Couldn&apos;t load tasks. <button className="font-medium underline" onClick={() => tasksQuery.refetch()}>Try again</button>
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <Empty
            icon={filtersActive ? <ListFilter /> : <CheckCheck />}
            title={filtersActive ? "No tasks match these filters" : emptyCopy[view][0]}
            body={filtersActive ? "Try removing a filter." : emptyCopy[view][1]}
            action={!filtersActive && view !== "done" ? <Button variant="primary" onClick={() => openNew()}><Plus aria-hidden /> New task</Button> : undefined}
          />
        </Card>
      ) : layout === "list" ? (
        <Card className="overflow-hidden">
          {sections.map(([label, tasks]) => (
            <div key={label || "all"}>
              {label && (
                <p className={cn("flex items-center justify-between bg-surface-2/60 px-4 py-1.5 text-micro font-medium", label === "Overdue" ? "text-danger-ink" : "text-muted")}>
                  {label}
                  <span className="tnum">{tasks.length}</span>
                </p>
              )}
              <TaskList tasks={tasks} showDue={label === "" || label === "Later" || label === "This week" || label === "Overdue"} />
            </div>
          ))}
        </Card>
      ) : (
        <div className="scroll-thin -mx-1 overflow-x-auto px-1 pb-2">
          <div className="grid w-max min-w-full grid-cols-4 gap-4 max-lg:auto-cols-[18rem] max-lg:grid-flow-col max-lg:grid-cols-none">
            {PRIORITIES.map((p) => {
              const col = visible.filter((t) => t.priority === p.value);
              return (
                <section key={p.value} aria-label={`${p.label} priority`} className="min-w-64 rounded-card border border-line bg-surface-2/50">
                  <h2 className="flex items-center gap-2 px-4 py-3 font-sans text-caption font-semibold text-ink-2">
                    <span className={cn("size-2 rounded-full", PRIORITY_DOT[p.value])} aria-hidden />
                    {p.label}
                    <span className="ms-auto rounded-full bg-surface px-1.5 text-micro tnum text-muted">{col.length}</span>
                  </h2>
                  <ul className="space-y-2 px-2 pb-2">
                    {col.map((t) => (
                      <li key={t.id} className="overflow-hidden rounded-control border border-line bg-surface shadow-card">
                        <TaskRow task={t} />
                      </li>
                    ))}
                    {col.length === 0 && <li className="px-2 py-6 text-center text-caption text-faint">None</li>}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <TasksView />
    </Suspense>
  );
}
