import {
  BarChart3,
  Bell,
  CalendarDays,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  Plug,
  Settings,
  Tag,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; keywords?: string };

export const PLAN_NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, keywords: "home today overview" },
  { href: "/tasks", label: "Tasks", icon: ListChecks, keywords: "todo list board" },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, keywords: "schedule month busy" },
  { href: "/analytics", label: "Analytics", icon: BarChart3, keywords: "insights productivity charts" },
];

export const TEAM_NAV: NavItem[] = [
  { href: "/team", label: "Team", icon: Users, keywords: "members people roles" },
  { href: "/workspace", label: "Workspaces", icon: FolderKanban, keywords: "projects spaces" },
  { href: "/tags", label: "Tags", icon: Tag, keywords: "labels" },
];

export const MORE_NAV: NavItem[] = [
  { href: "/notifications", label: "Notifications", icon: Bell, keywords: "inbox alerts" },
  { href: "/integrations", label: "Integrations", icon: Plug, keywords: "api webhooks calendar feed import export" },
  { href: "/settings", label: "Settings", icon: Settings, keywords: "profile account theme" },
];

export const ALL_NAV = [...PLAN_NAV, ...TEAM_NAV, ...MORE_NAV];
