import { describe, expect, it } from "vitest";
import { computeStreak, dayKey, parseTzOffset, startOfDay } from "@/lib/dates";

describe("dates", () => {
  it("buckets by the client's timezone", () => {
    const d = new Date("2026-03-10T23:30:00Z");
    expect(dayKey(d, 0)).toBe("2026-03-10");
    expect(dayKey(d, -60)).toBe("2026-03-11"); // UTC+1
    expect(dayKey(d, 300)).toBe("2026-03-10"); // UTC-5
    expect(startOfDay(d, -60).toISOString()).toBe("2026-03-10T23:00:00.000Z");
  });

  it("parses tzOffset", () => {
    expect(parseTzOffset(null)).toBe(0);
    expect(parseTzOffset("-330")).toBe(-330);
    expect(parseTzOffset("abc")).toBeNull();
    expect(parseTzOffset("9999")).toBeNull();
  });

  it("computes current and longest streaks", () => {
    const now = new Date("2026-03-10T12:00:00Z");
    expect(computeStreak([], now, 0)).toEqual({ current: 0, longest: 0 });
    expect(computeStreak(["2026-03-10", "2026-03-09", "2026-03-08", "2026-03-01", "2026-03-02"], now, 0)).toEqual({ current: 3, longest: 3 });
    // Yesterday still counts, a gap of two days does not.
    expect(computeStreak(["2026-03-09", "2026-03-08"], now, 0).current).toBe(2);
    expect(computeStreak(["2026-03-08"], now, 0).current).toBe(0);
  });
});
