"use client";

import { CalendarDays } from "lucide-react";
import { Check } from "@/components/ui/checkbox";
import { PriorityPill, TagChip } from "@/components/ui/badge";
import { useTaskDialog } from "@/components/tasks/TaskDialog";
import { useToggleTask } from "@/lib/hooks/queries";
import { formatDue, isOverdue } from "@/lib/format";
import type { Task } from "@/lib/types";
import { cn } from "@/lib/utils";

export function TaskRow({ task, showDue = true, className }: { task: Task; showDue?: boolean; className?: string }) {
  const { openTask } = useTaskDialog();
  const toggle = useToggleTask();
  const overdue = isOverdue(task.dueDate, task.completed);

  return (
    <div className={cn("group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-surface-2/70", className)}>
      <Check
        checked={task.completed}
        label={task.completed ? `Reopen ${task.title}` : `Complete ${task.title}`}
        onChange={(completed) => toggle.mutate({ id: task.id, completed })}
        className="mt-0.5"
      />
      <button onClick={() => openTask(task.id)} className="min-w-0 flex-1 text-start">
        <span className={cn("block truncate text-body font-medium", task.completed ? "text-muted line-through" : "text-ink")}>
          {task.title}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          {task.priority !== "no_priority" && <PriorityPill priority={task.priority} />}
          {showDue && task.dueDate && (
            <span className={cn("inline-flex items-center gap-1 text-micro", overdue ? "font-medium text-danger-ink" : "text-muted")}>
              <CalendarDays className="size-3" aria-hidden />
              {formatDue(task.dueDate)}
            </span>
          )}
          {task.tags.slice(0, 3).map((t) => (
            <TagChip key={t.id} name={t.name} color={t.color} />
          ))}
        </span>
      </button>
    </div>
  );
}

export function TaskList({ tasks, empty, showDue }: { tasks: Task[]; empty?: React.ReactNode; showDue?: boolean }) {
  if (tasks.length === 0) return <>{empty}</>;
  return (
    <ul className="divide-y divide-line">
      {tasks.map((t) => (
        <li key={t.id}>
          <TaskRow task={t} showDue={showDue} />
        </li>
      ))}
    </ul>
  );
}
