import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";

const TONES = [
  "bg-accent-soft text-accent-ink",
  "bg-success-soft text-success-ink",
  "bg-warning-soft text-warning-ink",
  "bg-sky-soft text-sky-ink",
  "bg-danger-soft text-danger-ink",
  "bg-surface-3 text-ink-2",
];

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export function Avatar({
  name,
  email,
  src,
  size = "md",
  className,
}: {
  name?: string | null;
  email?: string | null;
  src?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const label = name || email || "?";
  const dims = { xs: "size-6 text-[0.625rem]", sm: "size-7 text-micro", md: "size-9 text-caption", lg: "size-12 text-body" }[size];
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" className={cn("rounded-full object-cover", dims, className)} />;
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold", dims, TONES[hash(label) % TONES.length], className)}
    >
      {initials(label)}
    </span>
  );
}
