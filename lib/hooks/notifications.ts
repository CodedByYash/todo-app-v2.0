"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, json } from "@/lib/fetcher";
import { keys } from "@/lib/hooks/queries";
import type { AppNotification } from "@/lib/types";

function useNotificationMutation<V>(
  fn: (v: V) => Promise<unknown>,
  optimistic: (list: AppNotification[], v: V) => AppNotification[],
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey: keys.notifications });
      const prev = qc.getQueryData<AppNotification[]>(keys.notifications);
      qc.setQueryData<AppNotification[]>(keys.notifications, (old) => (old ? optimistic(old, v) : old));
      return { prev };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(keys.notifications, ctx?.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.notifications }),
  });
}

export const useMarkRead = () =>
  useNotificationMutation(
    ({ id, read }: { id: string; read: boolean }) =>
      api(`/api/notification/${id}`, { method: "PATCH", ...json({ read }) }),
    (list, { id, read }) => list.map((n) => (n.id === id ? { ...n, read } : n)),
  );

export const useMarkAllRead = () =>
  useNotificationMutation<void>(
    () => api("/api/notification", { method: "PATCH", ...json({ all: true }) }),
    (list) => list.map((n) => ({ ...n, read: true })),
  );

export const useDeleteNotification = () =>
  useNotificationMutation(
    (id: string) => api(`/api/notification/${id}`, { method: "DELETE" }),
    (list, id) => list.filter((n) => n.id !== id),
  );

export const useClearNotifications = () =>
  useNotificationMutation<void>(
    () => api("/api/notification", { method: "DELETE" }),
    () => [],
  );
