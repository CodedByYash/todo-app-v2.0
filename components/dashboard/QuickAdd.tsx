"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { useTaskDialog } from "@/components/tasks/TaskDialog";
import { useCreateTask } from "@/lib/hooks/queries";

/** One-line capture for today. Enter adds it; "More options" opens the full form. */
export function QuickAdd() {
  const [title, setTitle] = useState("");
  const create = useCreateTask();
  const { openNew } = useTaskDialog();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    const due = new Date();
    due.setHours(12, 0, 0, 0);
    try {
      await create.mutateAsync({ title: t, dueDate: due.toISOString() });
      setTitle("");
      toast.success("Added to today");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't add the task.");
    }
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-2">
      <label htmlFor="quick-add" className="sr-only">Add a task for today</label>
      <Input
        id="quick-add"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Add a task for today and press Enter"
        maxLength={255}
        autoComplete="off"
      />
      <Button type="submit" variant="primary" loading={create.isPending} disabled={!title.trim()} aria-label="Add task">
        <Plus aria-hidden /> <span className="hidden sm:inline">Add</span>
      </Button>
      <Button variant="secondary" onClick={() => openNew({ title: title.trim() })} className="hidden md:inline-flex">
        More options
      </Button>
    </form>
  );
}
