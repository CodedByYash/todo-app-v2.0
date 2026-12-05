"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Ring } from "@/components/charts/charts";
import { Segmented } from "@/components/ui/segmented";

const MODES = { focus: 25 * 60, break: 5 * 60 } as const;
type Mode = keyof typeof MODES;

/** Pomodoro timer. Uses the clock, not an interval count, so background tabs stay accurate. */
export function FocusTimer() {
  const [mode, setMode] = useState<Mode>("focus");
  const [remaining, setRemaining] = useState<number>(MODES.focus);
  const [running, setRunning] = useState(false);
  const endsAt = useRef(0);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const left = Math.max(0, Math.round((endsAt.current - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) setRunning(false);
    };
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [running]);

  const start = () => {
    endsAt.current = Date.now() + remaining * 1000;
    setRunning(true);
  };
  const reset = (m: Mode = mode) => {
    setRunning(false);
    setMode(m);
    setRemaining(MODES[m]);
  };

  const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = String(remaining % 60).padStart(2, "0");
  const done = remaining === 0;

  return (
    <div className="flex flex-col items-center gap-4">
      <Segmented
        label="Timer mode"
        value={mode}
        onChange={(m) => reset(m)}
        options={[
          { value: "focus", label: "Focus 25" },
          { value: "break", label: "Break 5" },
        ]}
      />
      <Ring value={1 - remaining / MODES[mode]} size={132} stroke={10} color={mode === "focus" ? "var(--accent)" : "var(--success)"} label={`${mm} minutes ${ss} seconds left`}>
        <span className="font-mono text-headline font-medium tnum text-ink" aria-live="off">
          {mm}:{ss}
        </span>
        <span className="text-micro text-muted">{done ? "Time's up" : running ? "Stay with it" : "Ready"}</span>
      </Ring>
      <div className="flex gap-2">
        {running ? (
          <Button onClick={() => setRunning(false)}><Pause aria-hidden /> Pause</Button>
        ) : (
          <Button variant="primary" onClick={done ? () => reset() : start}><Play aria-hidden /> {done ? "Restart" : remaining < MODES[mode] ? "Resume" : "Start"}</Button>
        )}
        <Button variant="ghost" size="icon" onClick={() => reset()} aria-label="Reset timer"><RotateCcw aria-hidden /></Button>
      </div>
    </div>
  );
}
