"use client";

import { useEffect, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useTheme, type ThemeMode } from "@/components/providers/ThemeProvider";
import { api, json } from "@/lib/fetcher";
import { cn } from "@/lib/utils";

type Profile = { id: string; name: string | null; email: string; bio: string | null; createdAt: string };
type Prefs = { receiveEmailNotifications?: boolean; defaultWorkspaceView?: "KANBAN" | "LIST" | "CALENDAR"; enableTaskAutoSave?: boolean };

function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description: string }) {
  return (
    <div className="flex items-center justify-between gap-6 py-3.5">
      <div className="min-w-0">
        <p className="text-body font-medium text-ink">{label}</p>
        <p className="text-caption text-muted">{description}</p>
      </div>
      <button
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn("press relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-accent" : "bg-surface-3")}
      >
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow-card transition-[inset-inline-start] duration-200", checked ? "start-[1.375rem]" : "start-0.5")} />
      </button>
    </div>
  );
}

const THEMES: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export default function SettingsPage() {
  const { update } = useSession();
  const qc = useQueryClient();
  const { mode, setMode } = useTheme();
  const profile = useQuery({ queryKey: ["profile"], queryFn: () => api<Profile>("/api/user/me") });
  const prefs = useQuery({ queryKey: ["prefs"], queryFn: () => api<Prefs>("/api/user/preferences") });

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (profile.data) {
      setName(profile.data.name ?? "");
      setBio(profile.data.bio ?? "");
    }
  }, [profile.data]);

  const dirty = profile.data && (name !== (profile.data.name ?? "") || bio !== (profile.data.bio ?? ""));

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Name can't be empty.");
    setSaving(true);
    setError("");
    try {
      await api("/api/user", { method: "PUT", ...json({ name: name.trim(), bio }) });
      await Promise.all([qc.invalidateQueries({ queryKey: ["profile"] }), update()]);
      toast.success("Profile saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your profile.");
    } finally {
      setSaving(false);
    }
  }

  async function savePref(patch: Prefs) {
    qc.setQueryData<Prefs>(["prefs"], (p) => ({ ...p, ...patch }));
    try {
      await api("/api/user/preferences", { method: "PUT", ...json(patch) });
    } catch {
      toast.error("Couldn't save that setting.");
      void qc.invalidateQueries({ queryKey: ["prefs"] });
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Your profile, appearance and preferences." />

      <Card>
        <CardHeader title="Profile" description="How you appear to teammates." />
        <CardBody>
          {profile.isLoading ? (
            <div className="space-y-4"><Skeleton className="h-12" /><Skeleton className="h-10" /><Skeleton className="h-24" /></div>
          ) : (
            <form onSubmit={saveProfile} className="space-y-4">
              <div className="flex items-center gap-4">
                <Avatar name={name} email={profile.data?.email} size="lg" />
                <div className="min-w-0">
                  <p className="truncate text-body font-medium text-ink">{profile.data?.email}</p>
                  <p className="text-caption text-muted">
                    Member since {profile.data ? new Date(profile.data.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" }) : ""}
                  </p>
                </div>
              </div>
              <Field label="Name" htmlFor="s-name" error={error}>
                <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
              </Field>
              <Field label="Bio" htmlFor="s-bio" hint="A line about you. Teammates can see it.">
                <Textarea id="s-bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} rows={3} />
              </Field>
              <div className="flex justify-start gap-2">
                <Button type="submit" variant="primary" loading={saving} disabled={!dirty}>Save profile</Button>
                {dirty && (
                  <Button variant="ghost" onClick={() => { setName(profile.data?.name ?? ""); setBio(profile.data?.bio ?? ""); setError(""); }}>
                    Discard
                  </Button>
                )}
              </div>
            </form>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Appearance" description="Taskito follows your device by default." />
        <CardBody>
          <div role="radiogroup" aria-label="Theme" className="grid max-w-md grid-cols-3 gap-3">
            {THEMES.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                role="radio"
                aria-checked={mode === value}
                onClick={() => setMode(value)}
                className={cn(
                  "press flex flex-col items-center gap-2 rounded-control border p-4 text-caption font-medium",
                  mode === value ? "border-accent bg-accent-soft text-accent-ink" : "border-line-strong text-ink-2 hover:bg-surface-2",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Preferences" />
        <CardBody className="divide-y divide-line pt-1">
          {prefs.isLoading ? (
            <Skeleton className="my-3 h-12" />
          ) : (
            <>
              <Toggle
                label="Email notifications"
                description="Get an email when a reminder is due or a teammate assigns you work."
                checked={prefs.data?.receiveEmailNotifications ?? true}
                onChange={(v) => void savePref({ receiveEmailNotifications: v })}
              />
              <Toggle
                label="Autosave task drafts"
                description="Keep what you typed if you close the task form by accident."
                checked={prefs.data?.enableTaskAutoSave ?? true}
                onChange={(v) => void savePref({ enableTaskAutoSave: v })}
              />
              <div className="flex items-center justify-between gap-6 py-3.5">
                <div>
                  <label htmlFor="s-view" className="text-body font-medium text-ink">Default tasks layout</label>
                  <p className="text-caption text-muted">How the Tasks page opens.</p>
                </div>
                <Select
                  id="s-view"
                  className="w-36"
                  value={prefs.data?.defaultWorkspaceView ?? "LIST"}
                  onChange={(e) => void savePref({ defaultWorkspaceView: e.target.value as Prefs["defaultWorkspaceView"] })}
                >
                  <option value="LIST">List</option>
                  <option value="KANBAN">Board</option>
                  <option value="CALENDAR">Calendar</option>
                </Select>
              </div>
            </>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Account" />
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-md text-caption text-muted">Signing out ends this session on this device only.</p>
          <Button onClick={() => void signOut({ callbackUrl: "/auth/signin" })}>
            <LogOut aria-hidden /> Sign out
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}
