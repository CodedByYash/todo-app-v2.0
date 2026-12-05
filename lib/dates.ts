/**
 * Timezone helpers. Clients pass `tzOffset` = `new Date().getTimezoneOffset()`
 * (minutes, UTC minus local, so UTC+5:30 is -330). All math uses that fixed
 * offset, which is accurate enough for bucketing "days".
 */
export const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/** Parses the tzOffset query value; null when present but invalid. */
export function parseTzOffset(value: string | null): number | null {
  if (value === null || value === "") return 0;
  if (!/^-?\d{1,4}$/.test(value)) return null;
  const n = Number(value);
  return n >= -840 && n <= 840 ? n : null;
}

/** Shifts a UTC instant so its UTC fields read as the client's local time. */
const toLocal = (d: Date, tz: number) => new Date(d.getTime() - tz * MINUTE_MS);

/** "YYYY-MM-DD" of the client's local day. */
export const dayKey = (d: Date, tz: number) =>
  toLocal(d, tz).toISOString().slice(0, 10);

/** UTC instant of the client's local midnight for the day containing `d`. */
export function startOfDay(d: Date, tz: number): Date {
  const local = toLocal(d, tz).getTime();
  return new Date(Math.floor(local / DAY_MS) * DAY_MS + tz * MINUTE_MS);
}

export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY_MS);

/** 0 = Sunday … 6 = Saturday in the client's timezone. */
export const localWeekday = (d: Date, tz: number) =>
  toLocal(d, tz).getUTCDay();

export const localHour = (d: Date, tz: number) => toLocal(d, tz).getUTCHours();

/** Consecutive-day streaks from a set of "YYYY-MM-DD" keys. */
export function computeStreak(keys: Iterable<string>, today: Date, tz: number) {
  const set = new Set(keys);
  if (set.size === 0) return { current: 0, longest: 0 };

  const dayNumber = (key: string) => Date.parse(`${key}T00:00:00Z`) / DAY_MS;
  const sorted = [...set].map(dayNumber).sort((a, b) => a - b);

  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    run = sorted[i] === sorted[i - 1] + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }

  const todayNumber = dayNumber(dayKey(today, tz));
  const days = new Set(sorted);
  let cursor = days.has(todayNumber) ? todayNumber : todayNumber - 1;
  let current = 0;
  while (days.has(cursor)) {
    current++;
    cursor--;
  }
  return { current, longest };
}
