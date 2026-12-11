/** Small RFC-4180 style CSV reader for importing tasks in the browser. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v !== "")) rows.push(row);
  return rows;
}

export type ImportTask = {
  title: string;
  description?: string;
  priority?: "no_priority" | "low" | "medium" | "high";
  dueDate?: string | null;
  completed?: boolean;
  tags?: string[];
};

const PRIORITIES = new Set(["no_priority", "low", "medium", "high"]);

/** Turn CSV text (header row required) into tasks for POST /api/import. */
export function csvToTasks(text: string): ImportTask[] {
  const [header, ...rows] = parseCsv(text);
  if (!header) return [];
  const col = (name: string) => header.findIndex((h) => h.trim().toLowerCase() === name.toLowerCase());
  const idx = { title: col("title"), description: col("description"), priority: col("priority"), dueDate: col("dueDate"), completed: col("completed"), tags: col("tags") };
  if (idx.title < 0) throw new Error('The CSV needs a "title" column.');
  return rows
    .map((r): ImportTask => {
      const get = (i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
      const priority = get(idx.priority).toLowerCase();
      const due = get(idx.dueDate);
      return {
        title: get(idx.title),
        description: get(idx.description) || undefined,
        priority: PRIORITIES.has(priority) ? (priority as ImportTask["priority"]) : undefined,
        dueDate: due && !Number.isNaN(Date.parse(due)) ? new Date(due).toISOString() : null,
        completed: /^(true|yes|1|done)$/i.test(get(idx.completed)),
        tags: get(idx.tags) ? get(idx.tags).split(";").map((t) => t.trim()).filter(Boolean) : undefined,
      };
    })
    .filter((t) => t.title);
}
