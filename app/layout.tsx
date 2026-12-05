import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/lib/provider/provider";
import { themeInitScript } from "@/components/providers/ThemeProvider";

export const metadata: Metadata = {
  title: { default: "Taskito", template: "%s · Taskito" },
  description:
    "Taskito is a calm task manager for your day: workspaces, due dates, tags, reminders and productivity insights in one place.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f8fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1020" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
