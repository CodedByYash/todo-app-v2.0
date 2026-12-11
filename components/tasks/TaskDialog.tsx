"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Check, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Kbd } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { PRIORITY_DOT } from "@/components/ui/badge";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useCreateTask, useDeleteTask, useUpdateTask } from "@/lib/hooks/queries";
import { api } from "@/lib/fetcher";
import { addDays, dayKey, fromDateInput, toDateInput } from "@/lib/format";
import { PRIORITIES, type Priority, type Tag, type Task } from "@/lib/types";
import { cn } from "@/lib/utils";

type Defaults = { dueDate?: string | null; priority?: Priority; title?: string };

type Ctx = {
  /** Open the dialog to add a task. */
  openNew: (defaults?: Defaults) => void;
  /** Open the dialog to edit an existing task by id. */
  openTask: (id: string) => void;
};

const TaskDialogContext = createContext<Ctx | null>(null);

export function useTaskDialog() {
  const ctx = useContext(TaskDialogContext);
  if (!ctx) throw new Error("useTaskDialog must be used within TaskDialogProvider");
  return ctx;
}

type State = { open: boolean; taskId: string | null; defaults: Defaults; nonce: number };

export function TaskDialogProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>({ open: false, taskId: null, defaults: {}, nonce: 0 });

  const openNew = useCallback(
    (defaults: Defaults = {}) =>
      setState((s) => ({ open: true, taskId: null, defaults, nonce: s.nonce + 1 })),
    [],
  );
  const openTask = useCallback(
    (id: string) => setState((s) => ({ open: true, taskId: id, defaults: {}, nonce: s.nonce + 1 })),
    [],
  );
  const value = useMemo(() => ({ openNew, openTask }), [openNew, openTask]);

  return (
    <TaskDialogContext.Provider value={value}>
      {children}
      <Dialog open={state.open} onOpenChange={(open) => setState((s) => ({ ...s, open }))}>
        {state.open && (
          <TaskDialogContent
            key={state.nonce}
            taskId={state.taskId}
            defaults={state.defaults}
            close={() => setState((s) => ({ ...s, open: false }))}
          />
        )}
      </Dialog>
    </TaskDialogContext.Provider>
  );
}

const QUICK_DATES = [
  { label: "Today", offset: 0 },
  { label: "Tomorrow", offset: 1 },
  { label: "Next week", offset: 7 },
] as const;

function TaskDialogContent({
  taskId,
  defaults,
  close,
}: {
  taskId: string | null;
  defaults: Defaults;
  close: () => void;
}) {
  const editing = taskId !== null;
  const existing = useQuery({
    queryKey: ["task", taskId],
    enabled: editing,
    queryFn: () => api<Task>(`/api/tasks/${taskId}`),
    staleTime: 0,
  });

  return (
    <DialogContent
      title={editing ? "Edit task" : "New task"}
      description={editing ? undefined : "Capture it now, sort it out later."}
      className="max-w-2xl"
    >
      {editing && existing.isLoading ? (
        <DialogBody className="space-y-4">
          <Skeleton className="h-10" />
          <Skeleton className="h-24" />
          <Skeleton className="h-10" />
        </DialogBody>
      ) : editing && existing.isError ? (
        <DialogBody>
          <p role="alert" className="text-body text-danger-ink">
            Couldn&apos;t load this task. It may have been deleted.
          </p>
        </DialogBody>
      ) : (
        <TaskForm task={existing.data ?? null} defaults={defaults} close={close} />
      )}
    </DialogContent>
  );
}

function TaskForm({
  task,
  defaults,
  close,
}: {
  task: Task | null;
  defaults: Defaults;
  close: () => void;
}) {
  const { workspaces, selectedWorkspace } = useWorkspace();
  const create = useCreateTask();
  const update = useUpdateTask();
  const remove = useDeleteTask();

  const [title, setTitle] = useState(task?.title ?? defaults.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? defaults.priority ?? "no_priority");
  const [due, setDue] = useState(toDateInput(task?.dueDate ?? defaults.dueDate ?? null));
  const [workspaceId, setWorkspaceId] = useState(task?.workspaceId ?? selectedWorkspace ?? "");
  const [tagIds, setTagIds] = useState<string[]>(task?.tags.map((t) => t.id) ?? []);
  const [error, setError] = useState("");

  const tags = useQuery({
    queryKey: ["tags", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => api<Tag[]>(`/api/tags?workspaceId=${workspaceId}`),
  });

  const busy = create.isPending || update.isPending || remove.isPending;

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (!title.trim()) return setError("Give the task a title.");
    if (!workspaceId) return setError("Pick a workspace.");
    setError("");
    const input = {
      title: title.trim(),
      description: description.trim() || null,
      priority,
      dueDate: fromDateInput(due),
      tagIds,
      workspaceId,
    };
    try {
      if (task) {
        await update.mutateAsync({ id: task.id, ...input });
        toast.success("Task saved");
      } else {
        await create.mutateAsync(input);
        toast.success("Task added");
      }
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the task.");
    }
  }

  async function toggleDone() {
    if (!task) return;
    try {
      await update.mutateAsync({ id: task.id, completed: !task.completed });
      toast.success(task.completed ? "Marked as open" : "Marked as done");
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update the task.");
    }
  }

  async function destroy() {
    if (!task || !window.confirm(`Delete "${task.title}"? This can't be undone.`)) return;
    try {
      await remove.mutateAsync(task.id);
      toast.success("Task deleted");
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete the task.");
    }
  }

  const today = dayKey(new Date());

  return (
    <form
      onSubmit={save}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void save();
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <DialogBody className="grid gap-x-6 gap-y-5 md:grid-cols-[1.2fr_1fr]">
        {/* left: what */}
        <div className="space-y-4">
          <Field label="Title" htmlFor="task-title" error={error && !title.trim() ? error : undefined}>
            <Input
              id="task-title"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={255}
              placeholder="What needs doing?"
              aria-invalid={!!error && !title.trim()}
            />
          </Field>
          <Field label="Notes" htmlFor="task-notes">
            <Textarea
              id="task-notes"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={5000}
              rows={4}
              placeholder="Details, links, anything to remember"
              className="min-h-24"
            />
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-caption font-medium text-ink-2">Priority</legend>
            <div className="grid grid-cols-4 gap-1.5">
              {PRIORITIES.map((p) => (
                <label key={p.value} className="cursor-pointer">
                  <input
                    type="radio"
                    name="priority"
                    value={p.value}
                    checked={priority === p.value}
                    onChange={() => setPriority(p.value)}
                    className="peer sr-only"
                  />
                  <span className="press flex h-9 items-center justify-center gap-1.5 rounded-control border border-line-strong bg-surface text-caption font-medium text-ink-2 peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent-ink peer-focus-visible:shadow-[var(--ring)]">
                    <span className={cn("size-2 rounded-full", PRIORITY_DOT[p.value])} aria-hidden />
                    {p.label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        {/* right: when and where */}
        <div className="space-y-4">
          <Field label="Due date" htmlFor="task-due">
            <Input id="task-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_DATES.map((q) => {
                const v = dayKey(addDays(new Date(), q.offset));
                return (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setDue(v)}
                    className={cn(
                      "press inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-micro font-medium",
                      due === v
                        ? "border-accent bg-accent-soft text-accent-ink"
                        : "border-line-strong text-ink-2 hover:bg-surface-2",
                    )}
                  >
                    <CalendarDays className="size-3" aria-hidden />
                    {q.label}
                  </button>
                );
              })}
              {due && (
                <button
                  type="button"
                  onClick={() => setDue("")}
                  className="h-7 rounded-full px-2.5 text-micro font-medium text-muted hover:text-ink"
                >
                  Clear
                </button>
              )}
            </div>
            {due && due < today && !task?.completed && (
              <p className="mt-1.5 text-caption text-warning-ink">This date has already passed.</p>
            )}
          </Field>

          <Field label="Workspace" htmlFor="task-ws">
            <Select
              id="task-ws"
              value={workspaceId}
              onChange={(e) => {
                setWorkspaceId(e.target.value);
                setTagIds([]);
              }}
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.workspacename}
                </option>
              ))}
            </Select>
          </Field>

          <fieldset>
            <legend className="mb-1.5 text-caption font-medium text-ink-2">Tags</legend>
            {tags.isLoading ? (
              <Skeleton className="h-7 w-2/3" />
            ) : tags.data && tags.data.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {tags.data.map((t) => {
                  const on = tagIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setTagIds((ids) => (on ? ids.filter((i) => i !== t.id) : [...ids, t.id]))
                      }
                      className={cn(
                        "press inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-micro font-medium",
                        on
                          ? "border-accent bg-accent-soft text-accent-ink"
                          : "border-line-strong text-ink-2 hover:bg-surface-2",
                      )}
                    >
                      {on ? (
                        <Check className="size-3" aria-hidden />
                      ) : (
                        <span className="size-2 rounded-full" style={{ backgroundColor: t.color }} aria-hidden />
                      )}
                      {t.name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-caption text-muted">No tags in this workspace yet.</p>
            )}
          </fieldset>
        </div>

        {error && title.trim() && (
          <p role="alert" className="text-caption text-danger-ink md:col-span-2">
            {error}
          </p>
        )}
      </DialogBody>

      <DialogFooter>
        <div className="flex items-center gap-1">
          {task && (
            <>
              <Button variant="ghost" size="sm" onClick={destroy} disabled={busy} className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink">
                <Trash2 aria-hidden /> Delete
              </Button>
              <Button variant="ghost" size="sm" onClick={toggleDone} disabled={busy}>
                <Check aria-hidden /> {task.completed ? "Reopen" : "Mark done"}
              </Button>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={create.isPending || update.isPending}>
            {task ? "Save changes" : "Add task"}
            <Kbd className="ms-1 border-white/30 bg-white/15 text-inherit">Ctrl ↵</Kbd>
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}
