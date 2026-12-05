const MS_DAY = 86_400_000;

export const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

/** Local calendar day key, e.g. 2026-12-04. */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const diffDays = (a: Date, b: Date) =>
  Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / MS_DAY);

/** "Today", "Tomorrow", "Yesterday", "Mon 8", or "8 Mar" for far dates. */
export function formatDue(iso: string | null, now = new Date()): string {
  if (!iso) return "No date";
  const d = new Date(iso);
  const diff = diffDays(d, now);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (Math.abs(diff) < 7)
    return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

export const isOverdue = (iso: string | null, completed: boolean, now = new Date()) =>
  !!iso && !completed && diffDays(new Date(iso), now) < 0;

/** "2m ago", "3h ago", "Yesterday", "12 Nov". */
export function timeAgo(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const s = Math.max(0, Math.round((now.getTime() - d.getTime()) / 1000));
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  const days = diffDays(now, d);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export const greeting = (now = new Date()) => {
  const h = now.getHours();
  return h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

/** Value for <input type="date"> from an ISO string (local day). */
export const toDateInput = (iso: string | null) => (iso ? dayKey(new Date(iso)) : "");

/** ISO string at local noon for a yyyy-mm-dd input (avoids off-by-one across timezones). */
export const fromDateInput = (v: string) => (v ? new Date(`${v}T12:00:00`).toISOString() : null);

export const initials = (nameOrEmail: string | null | undefined) =>
  (nameOrEmail || "?")
    .split(/[\s@.]+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
