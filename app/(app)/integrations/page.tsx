"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarSync, Check, Copy, Download, FileUp, KeyRound, Plug, Plus, RefreshCw, Send, Trash2, Webhook } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { ApiError, api, json } from "@/lib/fetcher";
import { csvToTasks } from "@/lib/csv-parse";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

type Token = { id: string; name: string; prefix: string; lastUsedAt: string | null; createdAt: string };
type Hook = { id: string; url: string; events: string[]; active: boolean; lastStatus: number | null; lastDeliveredAt: string | null; createdAt: string };

const EVENTS = ["task.created", "task.updated", "task.completed", "task.deleted"] as const;

function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          toast.error("Couldn't copy. Select the text and copy it manually.");
        }
      }}
    >
      {done ? <Check aria-hidden /> : <Copy aria-hidden />} {done ? "Copied" : label}
    </Button>
  );
}

function Secret({ title, value, note }: { title: string; value: string; note: string }) {
  return (
    <div role="status" className="space-y-2 rounded-control border border-success/40 bg-success-soft p-4">
      <p className="text-body font-medium text-success-ink">{title}</p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-control bg-surface px-3 py-2 font-mono text-caption text-ink">{value}</code>
        <CopyButton value={value} />
      </div>
      <p className="text-caption text-success-ink">{note}</p>
    </div>
  );
}

function CalendarFeed() {
  const qc = useQueryClient();
  const feed = useQuery({ queryKey: ["feed"], queryFn: () => api<{ url: string | null }>("/api/calendar/feed") });
  const set = useMutation({
    mutationFn: (method: "POST" | "DELETE") => api<{ url?: string | null }>("/api/calendar/feed", { method }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["feed"] }),
    onError: () => toast.error("Couldn't update the calendar feed."),
  });
  const url = feed.data?.url;

  return (
    <Card>
      <CardHeader
        title="Calendar feed"
        description="Subscribe in Google Calendar, Apple Calendar or Outlook to see your due dates and reminders there."
        action={<CalendarSync className="size-5 text-muted" aria-hidden />}
      />
      <CardBody className="space-y-4">
        {feed.isLoading ? (
          <Skeleton className="h-10" />
        ) : url ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-control bg-surface-2 px-3 py-2 font-mono text-caption text-ink-2">{url}</code>
              <CopyButton value={url} label="Copy link" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => { if (window.confirm("Create a new link? Calendars using the old one will stop updating.")) set.mutate("POST"); }} loading={set.isPending}>
                <RefreshCw aria-hidden /> Create new link
              </Button>
              <Button variant="ghost" onClick={() => set.mutate("DELETE")} className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink">Turn off</Button>
            </div>
            <p className="text-caption text-muted">Anyone with this link can see your task titles and due dates. Treat it like a password.</p>
          </>
        ) : (
          <Button variant="primary" onClick={() => set.mutate("POST")} loading={set.isPending}>Create calendar link</Button>
        )}
        <details className="text-caption text-muted">
          <summary className="cursor-pointer font-medium text-ink-2">How to subscribe</summary>
          <ul className="mt-2 list-disc space-y-1 ps-5">
            <li><b className="text-ink-2">Google Calendar:</b> Other calendars → From URL → paste the link.</li>
            <li><b className="text-ink-2">Apple Calendar:</b> File → New Calendar Subscription.</li>
            <li><b className="text-ink-2">Outlook:</b> Add calendar → Subscribe from web.</li>
          </ul>
          <p className="mt-2">Calendar apps refresh subscribed feeds every few hours, so new tasks may take a while to appear.</p>
        </details>
      </CardBody>
    </Card>
  );
}

function Tokens() {
  const [origin, setOrigin] = useState("https://your-app.example");
  useEffect(() => setOrigin(window.location.origin), []);
  const qc = useQueryClient();
  const tokens = useQuery({ queryKey: ["tokens"], queryFn: () => api<Token[]>("/api/tokens") });
  const [name, setName] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const [error, setError] = useState("");

  const create = useMutation({
    mutationFn: () => api<Token & { token: string }>("/api/tokens", { method: "POST", ...json({ name: name.trim() }) }),
    onSuccess: (t) => { setCreated(t.token); setName(""); setError(""); void qc.invalidateQueries({ queryKey: ["tokens"] }); },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't create the token."),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api(`/api/tokens/${id}`, { method: "DELETE" }),
    onSuccess: () => { toast.success("Token revoked"); void qc.invalidateQueries({ queryKey: ["tokens"] }); },
  });

  return (
    <Card>
      <CardHeader title="API access" description="Let scripts and other apps read and create your tasks." action={<KeyRound className="size-5 text-muted" aria-hidden />} />
      <CardBody className="space-y-4">
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) create.mutate(); }} className="flex flex-wrap items-end gap-2">
          <Field label="Token name" htmlFor="tok-name" error={error} className="min-w-48 flex-1">
            <Input id="tok-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Shortcuts on my phone" maxLength={60} />
          </Field>
          <Button type="submit" variant="primary" loading={create.isPending} disabled={!name.trim()}><Plus aria-hidden /> Create token</Button>
        </form>
        {created && <Secret title="Your new token" value={created} note="Copy it now. For security it won't be shown again." />}
        {tokens.isLoading ? (
          <Skeleton className="h-12" />
        ) : (tokens.data ?? []).length > 0 ? (
          <ul className="divide-y divide-line rounded-control border border-line">
            {tokens.data!.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-medium text-ink">{t.name}</p>
                  <p className="text-caption text-muted"><span className="font-mono">{t.prefix}…</span> · {t.lastUsedAt ? `used ${timeAgo(t.lastUsedAt)}` : "never used"}</p>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label={`Revoke ${t.name}`} className="hover:bg-danger-soft hover:text-danger-ink" onClick={() => { if (window.confirm(`Revoke "${t.name}"? Apps using it will stop working.`)) revoke.mutate(t.id); }}>
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <details className="text-caption text-muted">
          <summary className="cursor-pointer font-medium text-ink-2">Example request</summary>
          <pre className="scroll-thin mt-2 overflow-x-auto rounded-control bg-surface-2 p-3 font-mono text-micro text-ink-2">{`curl ${origin}/api/tasks \\\n  -H "Authorization: Bearer tsk_your_token"`}</pre>
        </details>
      </CardBody>
    </Card>
  );
}

function Webhooks() {
  const qc = useQueryClient();
  const hooks = useQuery({ queryKey: ["webhooks"], queryFn: () => api<Hook[]>("/api/webhooks") });
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>(["task.created", "task.completed"]);
  const [error, setError] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["webhooks"] });

  const create = useMutation({
    mutationFn: () => api<Hook & { secret: string }>("/api/webhooks", { method: "POST", ...json({ url: url.trim(), events }) }),
    onSuccess: (h) => { setSecret(h.secret); setUrl(""); setError(""); void refresh(); },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Couldn't create the webhook."),
  });
  const toggle = useMutation({
    mutationFn: (h: Hook) => api(`/api/webhooks/${h.id}`, { method: "PATCH", ...json({ active: !h.active }) }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/webhooks/${id}`, { method: "DELETE" }),
    onSuccess: () => { toast.success("Webhook deleted"); void refresh(); },
  });
  const test = useMutation({
    mutationFn: (id: string) => api<{ status: number; ok: boolean }>(`/api/webhooks/${id}/test`, { method: "POST" }),
    onSuccess: (r) => {
      if (r.ok) toast.success(`Ping delivered (${r.status})`);
      else toast.error(`Endpoint answered ${r.status || "with an error"}`);
      void refresh();
    },
    onError: () => toast.error("Couldn't send the test ping."),
  });

  return (
    <Card>
      <CardHeader title="Webhooks" description="Send an event to your own URL whenever a task changes. Works with Zapier, Make, n8n and custom servers." action={<Webhook className="size-5 text-muted" aria-hidden />} />
      <CardBody className="space-y-4">
        <form onSubmit={(e) => { e.preventDefault(); if (url.trim() && events.length) create.mutate(); }} className="space-y-3">
          <Field label="Endpoint URL" htmlFor="hook-url" error={error} hint="Must be https. Each request is signed with X-Taskito-Signature.">
            <Input id="hook-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/taskito" />
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-caption font-medium text-ink-2">Events</legend>
            <div className="flex flex-wrap gap-2">
              {EVENTS.map((ev) => {
                const on = events.includes(ev);
                return (
                  <button key={ev} type="button" aria-pressed={on} onClick={() => setEvents((s) => (on ? s.filter((x) => x !== ev) : [...s, ev]))}
                    className={cn("press inline-flex h-8 items-center gap-1.5 rounded-full border px-3 font-mono text-micro", on ? "border-accent bg-accent-soft text-accent-ink" : "border-line-strong text-ink-2 hover:bg-surface-2")}>
                    {on && <Check className="size-3" aria-hidden />}{ev}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <Button type="submit" variant="primary" loading={create.isPending} disabled={!url.trim() || !events.length}><Plus aria-hidden /> Add webhook</Button>
        </form>
        {secret && <Secret title="Signing secret" value={secret} note="Use it to verify the X-Taskito-Signature header. It won't be shown again." />}
        {hooks.isLoading ? (
          <Skeleton className="h-14" />
        ) : (hooks.data ?? []).length > 0 ? (
          <ul className="divide-y divide-line rounded-control border border-line">
            {hooks.data!.map((h) => (
              <li key={h.id} className="space-y-2 px-3 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 truncate font-mono text-caption text-ink">{h.url}</p>
                  <Badge tone={h.active ? "success" : "neutral"}>{h.active ? "Active" : "Paused"}</Badge>
                </div>
                <p className="text-caption text-muted">
                  {h.events.join(", ")} · {h.lastDeliveredAt ? `last ${h.lastStatus && h.lastStatus >= 200 && h.lastStatus < 300 ? "delivered" : "failed"} ${timeAgo(h.lastDeliveredAt)}${h.lastStatus ? ` (${h.lastStatus})` : ""}` : "no deliveries yet"}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => test.mutate(h.id)} loading={test.isPending && test.variables === h.id}><Send aria-hidden /> Send test</Button>
                  <Button size="sm" onClick={() => toggle.mutate(h)}>{h.active ? "Pause" : "Resume"}</Button>
                  <Button size="sm" variant="ghost" className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink" onClick={() => { if (window.confirm("Delete this webhook?")) remove.mutate(h.id); }}>Delete</Button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </CardBody>
    </Card>
  );
}

function ImportExport() {
  const { selectedWorkspace } = useWorkspace();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File) {
    if (!selectedWorkspace) return;
    setBusy(true);
    try {
      const text = await file.text();
      const tasks = file.name.toLowerCase().endsWith(".json")
        ? ((JSON.parse(text) as { tasks?: unknown[] }).tasks ?? (JSON.parse(text) as unknown[]))
        : csvToTasks(text);
      if (!Array.isArray(tasks) || tasks.length === 0) throw new Error("No tasks found in that file.");
      if (tasks.length > 500) throw new Error("Import up to 500 tasks at a time.");
      const r = await api<{ created: number; skipped: number; errors: { index: number; message: string }[] }>("/api/import", {
        method: "POST",
        ...json({ workspaceId: selectedWorkspace, tasks }),
      });
      toast.success(`Imported ${r.created} task${r.created === 1 ? "" : "s"}${r.skipped ? `, skipped ${r.skipped} duplicates` : ""}${r.errors.length ? `, ${r.errors.length} had errors` : ""}`);
      void qc.invalidateQueries();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't import that file.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const q = selectedWorkspace ? `&workspaceId=${selectedWorkspace}` : "";
  return (
    <Card>
      <CardHeader title="Import and export" description="Move tasks in from a spreadsheet or take a backup of this workspace." action={<FileUp className="size-5 text-muted" aria-hidden />} />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <a href={`/api/export?format=csv${q}`} download className={cn(buttonVariants({ variant: "secondary" }))}><Download aria-hidden /> Export CSV</a>
          <a href={`/api/export?format=json${q}`} download className={cn(buttonVariants({ variant: "secondary" }))}><Download aria-hidden /> Export JSON</a>
          <Button variant="primary" loading={busy} onClick={() => fileRef.current?.click()} disabled={!selectedWorkspace}><FileUp aria-hidden /> Import file</Button>
          <input ref={fileRef} type="file" accept=".csv,.json,text/csv,application/json" className="sr-only" aria-label="Choose a CSV or JSON file to import" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />
        </div>
        <p className="text-caption text-muted">
          CSV columns: <span className="font-mono">title, description, priority, dueDate, completed, tags</span> (tags separated by <span className="font-mono">;</span>). Tasks with the same title and due date are skipped.
        </p>
      </CardBody>
    </Card>
  );
}

const SOON = [
  ["Google Calendar", "Two-way sync"],
  ["Slack", "Post updates to a channel"],
  ["Notion", "Mirror tasks to a database"],
  ["GitHub", "Turn issues into tasks"],
];

export default function IntegrationsPage() {
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Integrations" description="Connect Taskito to the other apps you use." />
      <CalendarFeed />
      <Tokens />
      <Webhooks />
      <ImportExport />
      <Card>
        <CardHeader title="Coming soon" description="Direct connections we're planning next." action={<Plug className="size-5 text-muted" aria-hidden />} />
        <CardBody>
          <ul className="grid gap-3 sm:grid-cols-2">
            {SOON.map(([n, d]) => (
              <li key={n} className="flex items-center justify-between gap-3 rounded-control border border-dashed border-line-strong px-4 py-3">
                <div><p className="text-body font-medium text-ink-2">{n}</p><p className="text-caption text-muted">{d}</p></div>
                <Badge>Soon</Badge>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}
