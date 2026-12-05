import { AppShell } from "@/components/shell/AppShell";

/**
 * The shell (sidebar + top bar) lives here, so it stays mounted while only
 * the main area changes between routes.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
