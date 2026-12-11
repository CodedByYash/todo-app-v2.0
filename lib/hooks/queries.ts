"use client";

import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { api, json } from "@/lib/fetcher";
import { useWorkspace } from "@/components/WorkspaceProvider";
import type {
  AppNotification,
  Insights,
  Overview,
  Priority,
  SearchResults,
  Tag,
  Task,
} from "@/lib/types";

const tzOffset = () => new Date().getTimezoneOffset();

export const keys = {
  tasks: (p: object) => ["tasks", p] as const,
  tasksAll: ["tasks"] as const,
  overview: (ws: string | null) => ["overview", ws] as const,
  insights: (ws: string | null, days: number) => ["insights", ws, days] as const,
  notifications: ["notifications"] as const,
  tags: (ws: string | null) => ["tags", ws] as const,
  search: (q: string, ws: string | null) => ["search", q, ws] as const,
};

export type TaskQuery = {
  status?: "open" | "completed" | "all";
  from?: string;
  to?: string;
  q?: string;
  limit?: number;
};

export function useTasks(query: TaskQuery = {}, enabled = true) {
  const { selectedWorkspace } = useWorkspace();
  const params = { workspaceId: selectedWorkspace, status: "open", ...query };
  return useQuery({
    queryKey: keys.tasks(params),
    enabled: enabled && !!selectedWorkspace,
    placeholderData: keepPreviousData,
    queryFn: () => {
      const sp = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => v != null && v !== "" && sp.set(k, String(v)));
      return api<Task[]>(`/api/tasks?${sp}`);
    },
  });
}

export function useOverview() {
  const { selectedWorkspace } = useWorkspace();
  return useQuery({
    queryKey: keys.overview(selectedWorkspace),
    enabled: !!selectedWorkspace,
    queryFn: () =>
      api<Overview>(`/api/overview?workspaceId=${selectedWorkspace}&tzOffset=${tzOffset()}`),
  });
}

export function useInsights(days: number) {
  const { selectedWorkspace } = useWorkspace();
  return useQuery({
    queryKey: keys.insights(selectedWorkspace, days),
    enabled: !!selectedWorkspace,
    placeholderData: keepPreviousData,
    queryFn: () =>
      api<Insights>(`/api/insights?workspaceId=${selectedWorkspace}&days=${days}&tzOffset=${tzOffset()}`),
  });
}

export function useTags() {
  const { selectedWorkspace } = useWorkspace();
  return useQuery({
    queryKey: keys.tags(selectedWorkspace),
    enabled: !!selectedWorkspace,
    queryFn: () => api<Tag[]>(`/api/tags?workspaceId=${selectedWorkspace}`),
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: keys.notifications,
    refetchInterval: 60_000,
    queryFn: () => api<AppNotification[]>("/api/notification?limit=100"),
  });
}

export function useSearch(q: string) {
  const { selectedWorkspace } = useWorkspace();
  const term = q.trim();
  return useQuery({
    queryKey: keys.search(term, selectedWorkspace),
    enabled: term.length > 0,
    placeholderData: keepPreviousData,
    queryFn: () =>
      api<SearchResults>(
        `/api/search?q=${encodeURIComponent(term)}${selectedWorkspace ? `&workspaceId=${selectedWorkspace}` : ""}`,
      ),
  });
}

export type TaskInput = {
  title: string;
  description?: string | null;
  priority?: Priority;
  dueDate?: string | null;
  tagIds?: string[];
  workspaceId?: string;
  completed?: boolean;
};

/** Anything that changes tasks also changes the summaries built from them. */
function useInvalidateTaskData() {
  const qc = useQueryClient();
  return () => {
    for (const k of ["tasks", "overview", "insights", "notifications"]) {
      void qc.invalidateQueries({ queryKey: [k] });
    }
  };
}

export function useCreateTask() {
  const { selectedWorkspace } = useWorkspace();
  const invalidate = useInvalidateTaskData();
  return useMutation({
    mutationFn: (input: TaskInput) =>
      api<Task>("/api/tasks", {
        method: "POST",
        ...json({ workspaceId: selectedWorkspace, ...input }),
      }),
    onSuccess: invalidate,
  });
}

export function useUpdateTask() {
  const invalidate = useInvalidateTaskData();
  return useMutation({
    mutationFn: ({ id, ...input }: Partial<TaskInput> & { id: string }) =>
      api<Task>(`/api/tasks/${id}`, { method: "PUT", ...json(input) }),
    onSuccess: invalidate,
  });
}

export function useDeleteTask() {
  const invalidate = useInvalidateTaskData();
  return useMutation({
    mutationFn: (id: string) => api<unknown>(`/api/tasks/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  });
}

/**
 * Toggle completion with an optimistic update, so the checkbox responds
 * instantly and rolls back if the server refuses.
 */
export function useToggleTask() {
  const qc = useQueryClient();
  const invalidate = useInvalidateTaskData();
  return useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      api<Task>(`/api/tasks/${id}`, { method: "PUT", ...json({ completed }) }),
    onMutate: async ({ id, completed }) => {
      await qc.cancelQueries({ queryKey: ["tasks"] });
      const snapshots = qc.getQueriesData<Task[]>({ queryKey: ["tasks"] });
      qc.setQueriesData<Task[]>({ queryKey: ["tasks"] }, (old) =>
        old?.map((t) => (t.id === id ? { ...t, completed } : t)),
      );
      return { snapshots };
    },
    onError: (_e, _v, ctx) => ctx?.snapshots.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: invalidate,
  });
}
