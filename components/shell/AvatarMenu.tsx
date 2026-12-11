"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { Bell, Keyboard, LogOut, Monitor, Moon, Plug, Settings, Sun } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/dropdown";
import { useTheme, type ThemeMode } from "@/components/providers/ThemeProvider";
import { cn } from "@/lib/utils";

const THEMES: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "system", label: "System", icon: Monitor },
  { value: "dark", label: "Dark", icon: Moon },
];

export function AvatarMenu({ onShowShortcuts }: { onShowShortcuts: () => void }) {
  const { data } = useSession();
  const { mode, setMode } = useTheme();
  const user = data?.user;

  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          aria-label="Account menu"
          className="press rounded-full ring-offset-2 ring-offset-page hover:ring-2 hover:ring-line-strong data-[state=open]:ring-2 data-[state=open]:ring-accent"
        >
          <Avatar name={user?.name} email={user?.email} src={user?.image} size="md" />
        </button>
      </MenuTrigger>
      <MenuContent className="w-64">
        <div className="flex items-center gap-3 px-2.5 py-2">
          <Avatar name={user?.name} email={user?.email} src={user?.image} size="md" />
          <div className="min-w-0">
            <p className="truncate text-body font-medium text-ink">{user?.name ?? "Your account"}</p>
            <p className="truncate text-caption text-muted">{user?.email}</p>
          </div>
        </div>
        <MenuSeparator />
        <MenuItem asChild>
          <Link href="/settings"><Settings aria-hidden /> Profile &amp; settings</Link>
        </MenuItem>
        <MenuItem asChild>
          <Link href="/notifications"><Bell aria-hidden /> Notifications</Link>
        </MenuItem>
        <MenuItem asChild>
          <Link href="/integrations"><Plug aria-hidden /> Integrations</Link>
        </MenuItem>
        <MenuItem onSelect={onShowShortcuts}>
          <Keyboard aria-hidden /> Keyboard shortcuts
        </MenuItem>
        <MenuSeparator />
        <div className="px-2.5 py-1.5" role="radiogroup" aria-label="Theme">
          <p className="mb-1.5 text-micro font-medium text-muted">Theme</p>
          <div className="grid grid-cols-3 gap-1 rounded-control bg-surface-2 p-0.5">
            {THEMES.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                role="radio"
                aria-checked={mode === value}
                onClick={() => setMode(value)}
                className={cn(
                  "press flex h-8 items-center justify-center gap-1.5 rounded-[0.5rem] text-caption font-medium",
                  mode === value ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink",
                )}
              >
                <Icon className="size-3.5" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </div>
        <MenuSeparator />
        <MenuItem danger onSelect={() => void signOut({ callbackUrl: "/auth/signin" })}>
          <LogOut aria-hidden /> Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
