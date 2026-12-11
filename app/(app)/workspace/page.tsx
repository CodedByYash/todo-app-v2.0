"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { FolderKanban, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Empty } from "@/components/ui/empty";
import { Field, Input, Select } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { useWorkspace, type Workspace } from "@/components/WorkspaceProvider";
import { api, json } from "@/lib/fetcher";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

function CreateWorkspace({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { refreshWorkspaces } = useWorkspace();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<"PERSONAL" | "PROFESSIONAL">("PERSONAL");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await api<Workspace>("/api/workspaces", {
        method: "POST",
        ...json({ workspacename: name.trim(), description: description.trim() || null, type }),
      });
      await refreshWorkspaces(created.id);
      toast.success("Workspace created");
      setName(""); setDescription("");
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the workspace.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New workspace" description="Keep different areas of life or work separate." className="max-w-md">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <Field label="Name" htmlFor="ws-name" error={error}>
              <Input id="ws-name" autoFocus required maxLength={255} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Type" htmlFor="ws-type">
              <Select id="ws-type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
                <option value="PERSONAL">Personal</option>
                <option value="PROFESSIONAL">Team</option>
              </Select>
            </Field>
            <Field label="Description (optional)" htmlFor="ws-desc">
              <Input id="ws-desc" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
          </DialogBody>
          <DialogFooter className="justify-end">
            <Button onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busy} disabled={!name.trim()}>Create workspace</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function WorkspacePage() {
  const { data: session } = useSession();
  const { workspaces, selectedWorkspace, setSelectedWorkspace, refreshWorkspaces } = useWorkspace();
  const [creating, setCreating] = useState(false);

  async function remove(ws: Workspace) {
    if (!window.confirm(`Delete "${ws.workspacename}" and all of its tasks? This can't be undone.`)) return;
    try {
      await api(`/api/workspaces/${ws.id}`, { method: "DELETE" });
      toast.success("Workspace deleted");
      await refreshWorkspaces();
    } catch {
      toast.error("Couldn't delete the workspace.");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workspaces"
        description="Keep personal and team work in separate workspaces."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus aria-hidden /> New workspace</Button>}
      />
      <CreateWorkspace open={creating} onOpenChange={setCreating} />

      {workspaces.length === 0 ? (
        <Card>
          <Empty icon={<FolderKanban />} title="No workspaces yet" body="Create one to start adding tasks." action={<Button variant="primary" onClick={() => setCreating(true)}><Plus aria-hidden /> New workspace</Button>} />
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {workspaces.map((ws) => {
            const active = selectedWorkspace === ws.id;
            const isOwner = ws.ownerId === session?.user?.id;
            const count = ws.members?.length ?? 1;
            return (
              <li key={ws.id}>
                <Card className={cn("flex h-full flex-col p-5 transition-shadow", active && "border-accent shadow-[0_0_0_1px_var(--accent),var(--elev-card)]")}>
                  <button onClick={() => void setSelectedWorkspace(ws.id)} className="flex items-start gap-3 text-start" aria-pressed={active}>
                    <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-control", active ? "bg-accent-soft text-accent-ink" : "bg-surface-2 text-muted")}>
                      <FolderKanban className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-display text-lead font-semibold text-ink">{ws.workspacename}</span>
                      <span className="mt-0.5 flex items-center gap-2">
                        <Badge tone={ws.type === "PROFESSIONAL" ? "accent" : "neutral"}>{ws.type === "PROFESSIONAL" ? "Team" : "Personal"}</Badge>
                        {active && <Badge tone="success">Active</Badge>}
                      </span>
                    </span>
                  </button>
                  {ws.description && <p className="mt-3 line-clamp-2 text-caption text-muted">{ws.description}</p>}
                  <div className="mt-auto flex items-center justify-between pt-4 text-caption text-muted">
                    <span className="inline-flex items-center gap-1.5"><Users className="size-3.5" aria-hidden />{plural(count, "member")}</span>
                    {isOwner && (
                      <Button variant="ghost" size="icon-sm" aria-label={`Delete ${ws.workspacename}`} className="hover:bg-danger-soft hover:text-danger-ink" onClick={() => void remove(ws)}>
                        <Trash2 aria-hidden />
                      </Button>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
