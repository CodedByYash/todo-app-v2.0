/** Minimal RFC 5545 writer for the calendar feed. */

const escapeText = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");

/** Folds lines longer than 75 octets (continuation lines start with a space). */
function fold(line: string): string {
  if (Buffer.byteLength(line) <= 75) return line;
  const out: string[] = [];
  let current = "";
  for (const ch of line) {
    const limit = out.length === 0 ? 75 : 74;
    if (Buffer.byteLength(current + ch) > limit) {
      out.push(current);
      current = ch;
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out.join("\r\n ");
}

const pad = (n: number) => String(n).padStart(2, "0");
const utcStamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const dateOnly = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;

const PRIORITY_LABEL: Record<string, string | undefined> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

export type IcsTask = {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  dueDate: Date;
  updatedAt: Date;
};
export type IcsReminder = {
  id: string;
  title: string;
  body: string | null;
  reminderDate: Date;
  updatedAt: Date;
};

export function buildCalendar(tasks: IcsTask[], reminders: IcsReminder[], now = new Date()) {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Taskito//Calendar feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Taskito",
  ];
  const stamp = utcStamp(now);

  for (const t of tasks) {
    const label = PRIORITY_LABEL[t.priority];
    const next = new Date(t.dueDate.getTime() + 24 * 60 * 60 * 1000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:task-${t.id}@taskito`,
      `DTSTAMP:${stamp}`,
      `LAST-MODIFIED:${utcStamp(t.updatedAt)}`,
      `DTSTART;VALUE=DATE:${dateOnly(t.dueDate)}`,
      `DTEND;VALUE=DATE:${dateOnly(next)}`,
      `SUMMARY:${escapeText(label ? `[${label}] ${t.title}` : t.title)}`,
      ...(t.description ? [`DESCRIPTION:${escapeText(t.description)}`] : []),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }

  for (const r of reminders) {
    const end = new Date(r.reminderDate.getTime() + 30 * 60 * 1000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:reminder-${r.id}@taskito`,
      `DTSTAMP:${stamp}`,
      `LAST-MODIFIED:${utcStamp(r.updatedAt)}`,
      `DTSTART:${utcStamp(r.reminderDate)}`,
      `DTEND:${utcStamp(end)}`,
      `SUMMARY:${escapeText(`Reminder: ${r.title}`)}`,
      ...(r.body ? [`DESCRIPTION:${escapeText(r.body)}`] : []),
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
