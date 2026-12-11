export type Priority = "no_priority" | "low" | "medium" | "high";

export type Tag = { id: string; name: string; color: string };

export type Task = {
  id: string;
  title: string;
  description: string | null;
  completed: boolean;
  completedAt: string | null;
  priority: Priority;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  workspaceId: string;
  tags: Tag[];
};

export type NotificationKind = "info" | "task" | "reminder" | "team" | "system";

export type AppNotification = {
  id: string;
  title: string;
  body: string;
  kind: NotificationKind;
  href: string | null;
  read: boolean;
  createdAt: string;
};

export type Reminder = {
  id: string;
  title: string;
  body: string | null;
  reminderDate: string;
  completed: boolean;
};

export type ActivityItem = {
  id: string;
  action: string;
  createdAt: string;
  user: { id: string; name: string | null; email: string };
  task: { id: string; title: string } | null;
};

export type Overview = {
  today: { total: number; completed: number; tasks: Task[] };
  overdue: Task[];
  upcoming: Task[];
  noDate: number;
  week: { date: string; total: number; completed: number }[];
  streak: { current: number; longest: number };
  score: number;
  reminders: Reminder[];
  activity: ActivityItem[];
  team: { members: number; openTasks: number };
};

export type Insights = {
  range: { from: string; to: string; days: number };
  totals: {
    created: number;
    completed: number;
    open: number;
    overdue: number;
    completionRate: number;
    onTimeRate: number;
    avgCompletionHours: number;
  };
  previous: { created: number; completed: number };
  daily: { date: string; created: number; completed: number }[];
  byPriority: { priority: Priority; open: number; completed: number }[];
  byTag: { tagId: string; name: string; color: string; open: number; completed: number }[];
  byWeekday: { weekday: number; completed: number }[];
  byHour: { hour: number; completed: number }[];
  streak: { current: number; longest: number };
  workspaces: { id: string; name: string; open: number; completed: number }[];
  score: number;
  topOverdue: { id: string; title: string; dueDate: string; priority: Priority }[];
};

export type SearchResults = {
  tasks: { id: string; title: string; priority: Priority; completed: boolean; dueDate: string | null; workspaceId: string }[];
  tags: { id: string; name: string; color: string; workspaceId: string }[];
  workspaces: { id: string; workspacename: string }[];
};

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
  { value: "no_priority", label: "None" },
];

export const priorityLabel = (p: Priority) =>
  PRIORITIES.find((x) => x.value === p)?.label ?? "None";
