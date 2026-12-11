"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus, Tag as TagIcon, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { Field, Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useTags } from "@/lib/hooks/queries";
import { ApiError, api, json } from "@/lib/fetcher";
import { cn } from "@/lib/utils";

const PALETTE = ["#4f46e5", "#12a594", "#e5894a", "#c2428f", "#2b7bc4", "#d92d3a", "#7a8aa8"];

export default function TagsPage() {
  const { selectedWorkspace } = useWorkspace();
  const qc = useQueryClient();
  const { data: tags, isLoading, isError } = useTags();
  const refresh = () => qc.invalidateQueries({ queryKey: ["tags"] });

  const [name, setName] = useState("");
  const [color, setColor] = useState(PALETTE[0]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const create = useMutation({
    mutationFn: () => api("/api/tags", { method: "POST", ...json({ name: name.trim(), color, workspaceId: selectedWorkspace }) }),
    onSuccess: () => { setName(""); setError(""); toast.success("Tag created"); void refresh(); },
    onError: (e) => setError(e instanceof ApiError && e.status === 409 ? "A tag with that name already exists." : "Couldn't create the tag."),
  });
  const rename = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) => api(`/api/tags/${id}`, { method: "PATCH", ...json({ name: next }) }),
    onSuccess: () => { setEditing(null); void refresh(); },
    onError: (e) => { setEditing(null); toast.error(e instanceof ApiError && e.status === 409 ? "A tag with that name already exists." : "Couldn't rename the tag."); },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/tags/${id}`, { method: "DELETE" }),
    onSuccess: () => { toast.success("Tag deleted"); void refresh(); },
    onError: () => toast.error("Couldn't delete the tag."),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Tags" description="Label tasks in this workspace so they're easy to filter." />

      <Card className="p-5">
        <form
          onSubmit={(e) => { e.preventDefault(); if (name.trim()) create.mutate(); }}
          className="flex flex-wrap items-end gap-4"
        >
          <Field label="New tag" htmlFor="tag-name" error={error} className="min-w-52 flex-1">
            <Input id="tag-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} placeholder="e.g. Errands" />
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-caption font-medium text-ink-2">Color</legend>
            <div className="flex h-10 items-center gap-2">
              {PALETTE.map((c) => (
                <label key={c} className="cursor-pointer">
                  <input type="radio" name="tag-color" value={c} checked={color === c} onChange={() => setColor(c)} className="peer sr-only" />
                  <span
                    className="block size-6 rounded-full ring-offset-2 ring-offset-surface peer-checked:ring-2 peer-focus-visible:ring-2"
                    style={{ backgroundColor: c, ["--tw-ring-color" as string]: c }}
                    title={c}
                  />
                  <span className="sr-only">{c}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Button type="submit" variant="primary" loading={create.isPending} disabled={!name.trim() || !selectedWorkspace}>
            <Plus aria-hidden /> Add tag
          </Button>
        </form>
      </Card>

      {isLoading ? (
        <Card className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</Card>
      ) : isError ? (
        <Card className="p-5 text-body text-danger-ink" role="alert">Couldn&apos;t load tags.</Card>
      ) : !tags?.length ? (
        <Card><Empty icon={<TagIcon />} title="No tags yet" body="Add your first tag above." /></Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {tags.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-5 py-3">
                <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: t.color }} aria-hidden />
                {editing === t.id ? (
                  <>
                    <Input
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && editName.trim() && editName.trim() !== t.name) rename.mutate({ id: t.id, next: editName.trim() });
                        if (e.key === "Escape") setEditing(null);
                      }}
                      maxLength={50}
                      aria-label="Tag name"
                      className="h-9 flex-1"
                    />
                    <Button variant="ghost" size="icon-sm" aria-label="Save name" className="text-success-ink" onClick={() => editName.trim() && editName.trim() !== t.name ? rename.mutate({ id: t.id, next: editName.trim() }) : setEditing(null)}><Check aria-hidden /></Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Cancel" onClick={() => setEditing(null)}><X aria-hidden /></Button>
                  </>
                ) : (
                  <>
                    <span className={cn("min-w-0 flex-1 truncate text-body font-medium text-ink")}>{t.name}</span>
                    <Button variant="ghost" size="icon-sm" aria-label={`Rename ${t.name}`} onClick={() => { setEditing(t.id); setEditName(t.name); }}><Pencil aria-hidden /></Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${t.name}`}
                      className="hover:bg-danger-soft hover:text-danger-ink"
                      onClick={() => { if (window.confirm(`Delete the tag "${t.name}"? It will be removed from its tasks.`)) remove.mutate(t.id); }}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
