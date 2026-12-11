"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { Search, ShieldCheck, UserMinus, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { Input, Select } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { api, json } from "@/lib/fetcher";
import { plural } from "@/lib/format";

type Role = "OWNER" | "ADMIN" | "MEMBER" | "GUEST";
type Member = { id: string; role: Role; userId: string; user: { id: string; name: string | null; email: string; profilePicture: string | null } };
type Found = { id: string; name: string | null; email: string };

const ROLE_INFO: Record<Role, string> = {
  OWNER: "Full control, including deleting the workspace.",
  ADMIN: "Manage members and tags.",
  MEMBER: "Create and edit their own tasks.",
  GUEST: "Limited access.",
};
const ROLE_TONE = { OWNER: "accent", ADMIN: "success", MEMBER: "neutral", GUEST: "warning" } as const;

export default function TeamPage() {
  const { data: session } = useSession();
  const { selectedWorkspace, workspaces } = useWorkspace();
  const qc = useQueryClient();
  const workspace = workspaces.find((w) => w.id === selectedWorkspace);
  const base = `/api/workspaces/${selectedWorkspace}/members`;

  const members = useQuery({
    queryKey: ["members", selectedWorkspace],
    enabled: !!selectedWorkspace,
    queryFn: () => api<Member[]>(base),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["members", selectedWorkspace] });

  const me = members.data?.find((m) => m.userId === session?.user?.id);
  const canManage = me?.role === "OWNER" || me?.role === "ADMIN";

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Found[] | null>(null);
  const [searching, setSearching] = useState(false);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const term = query.trim();
    if (!term) return;
    setSearching(true);
    try {
      const data = await api<{ existingUser: Found[] }>(`/api/user/search?query=${encodeURIComponent(term)}`);
      const ids = new Set(members.data?.map((m) => m.userId));
      setResults(data.existingUser.filter((u) => !ids.has(u.id)));
    } catch {
      toast.error("Search failed. Try again.");
    } finally {
      setSearching(false);
    }
  }

  const add = useMutation({
    mutationFn: (userId: string) => api(base, { method: "POST", ...json({ userId, role: "MEMBER" }) }),
    onSuccess: (_d, userId) => {
      setResults((r) => r?.filter((u) => u.id !== userId) ?? null);
      toast.success("Member added");
      void refresh();
    },
    onError: () => toast.error("Couldn't add that person."),
  });
  const changeRole = useMutation({
    mutationFn: ({ m, role }: { m: Member; role: Role }) => api(`${base}/${m.userId}`, { method: "PATCH", ...json({ role }) }),
    onSuccess: () => { toast.success("Role updated"); void refresh(); },
    onError: () => { toast.error("You can't change that role."); void refresh(); },
  });
  const remove = useMutation({
    mutationFn: (m: Member) => api(`${base}/${m.userId}`, { method: "DELETE" }),
    onSuccess: () => { toast.success("Removed"); void refresh(); },
    onError: () => toast.error("You can't remove this member."),
  });

  const list = members.data ?? [];
  const order: Role[] = ["OWNER", "ADMIN", "MEMBER", "GUEST"];
  const sorted = [...list].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role) || (a.user.name ?? a.user.email).localeCompare(b.user.name ?? b.user.email));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description={workspace ? `${plural(list.length, "person", "people")} in ${workspace.workspacename}.` : "Select a workspace to see its people."}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          {canManage && (
            <Card>
              <CardHeader title="Add people" description="Find existing Taskito users by name or email." />
              <CardBody className="space-y-3">
                <form onSubmit={search} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
                    <Input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Find people by name or email" placeholder="Name or email" className="ps-9" />
                  </div>
                  <Button type="submit" variant="primary" loading={searching} disabled={!query.trim()}>Search</Button>
                </form>
                {results && (
                  results.length === 0 ? (
                    <p className="text-caption text-muted">No one new found for “{query.trim()}”.</p>
                  ) : (
                    <ul className="divide-y divide-line rounded-control border border-line">
                      {results.map((u) => (
                        <li key={u.id} className="flex items-center gap-3 px-3 py-2.5">
                          <Avatar name={u.name} email={u.email} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-body font-medium text-ink">{u.name || u.email}</span>
                            <span className="block truncate text-caption text-muted">{u.email}</span>
                          </span>
                          <Button size="sm" onClick={() => add.mutate(u.id)} loading={add.isPending && add.variables === u.id}>
                            <UserPlus aria-hidden /> Add
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )
                )}
              </CardBody>
            </Card>
          )}

          <Card className="overflow-hidden">
            {members.isLoading ? (
              <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
            ) : members.isError ? (
              <p role="alert" className="p-5 text-body text-danger-ink">Couldn&apos;t load team members.</p>
            ) : sorted.length === 0 ? (
              <Empty icon={<Users />} title="No members yet" />
            ) : (
              <ul className="divide-y divide-line">
                {sorted.map((m) => {
                  const isSelf = m.userId === session?.user?.id;
                  const editable = canManage && !isSelf && m.role !== "OWNER" && (me?.role === "OWNER" || m.role !== "ADMIN");
                  const display = m.user.name || m.user.email;
                  return (
                    <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <Avatar name={m.user.name} email={m.user.email} src={m.user.profilePicture} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-body font-medium text-ink">
                          {display}
                          {isSelf && <span className="ms-1.5 text-caption font-normal text-muted">(you)</span>}
                        </p>
                        <p className="truncate text-caption text-muted">{m.user.email}</p>
                      </div>
                      {editable ? (
                        <Select
                          value={m.role}
                          onChange={(e) => changeRole.mutate({ m, role: e.target.value as Role })}
                          aria-label={`Role for ${display}`}
                          className="h-9 w-32"
                        >
                          {me?.role === "OWNER" && <option value="ADMIN">Admin</option>}
                          <option value="MEMBER">Member</option>
                          <option value="GUEST">Guest</option>
                        </Select>
                      ) : (
                        <Badge tone={ROLE_TONE[m.role]} className="capitalize">{m.role.toLowerCase()}</Badge>
                      )}
                      {((editable && canManage) || (isSelf && m.role !== "OWNER")) && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={isSelf ? "Leave workspace" : `Remove ${display}`}
                          className="hover:bg-danger-soft hover:text-danger-ink"
                          onClick={() => {
                            if (window.confirm(`Are you sure you want to ${isSelf ? "leave this workspace" : `remove ${display}`}?`)) remove.mutate(m);
                          }}
                        >
                          <UserMinus aria-hidden />
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <Card className="self-start">
          <CardHeader title="Roles" action={<ShieldCheck className="size-4 text-muted" aria-hidden />} />
          <CardBody className="pt-3">
            <dl className="space-y-3">
              {order.map((r) => (
                <div key={r}>
                  <dt><Badge tone={ROLE_TONE[r]} className="capitalize">{r.toLowerCase()}</Badge></dt>
                  <dd className="mt-1 text-caption text-muted">{ROLE_INFO[r]}</dd>
                </div>
              ))}
            </dl>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
