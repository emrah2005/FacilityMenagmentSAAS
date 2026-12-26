import { APP_NAME, DESCRIPTOR, WORDMARK } from "@/lib/brand";
import { cn } from "@/lib/utils";

// The horizontal logo of the brand kit. Inside "on-dark" it turns white.
export function Brand({ large = false }: { large?: boolean }) {
  return (
    <span
      role="img"
      aria-label={APP_NAME}
      className={cn(
        "inline-flex items-center font-display text-ink",
        large ? "gap-4" : "gap-2.5",
      )}
    >
      <span
        className={cn(
          "leading-none font-black tracking-tight",
          large ? "text-6xl" : "text-[1.75rem]",
        )}
      >
        {WORDMARK}
      </span>
      <span
        className={cn("w-0.5 self-stretch bg-accent", large ? "my-0" : "-my-1")}
      />
      <span
        className={cn(
          "leading-tight font-semibold tracking-[0.18em] text-muted uppercase",
          large ? "text-base" : "text-[0.625rem]",
        )}
      >
        {DESCRIPTOR.map((word) => (
          <span key={word} className="block">
            {word}
          </span>
        ))}
      </span>
    </span>
  );
}

// The connected line of the brand kit. It is decoration only.
export function BrandPath({ className }: { className?: string }) {
  const points = [
    [8, 188],
    [78, 188],
    [78, 82],
    [148, 82],
    [148, 152],
    [218, 152],
    [218, 12],
    [288, 12],
    [288, 117],
    [358, 117],
  ];
  return (
    <svg viewBox="0 0 366 200" aria-hidden className={className}>
      <polyline
        points={points.map((point) => point.join(",")).join(" ")}
        fill="none"
        stroke="var(--color-accent)"
        strokeWidth="4"
      />
      {points.map(([x, y]) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="7"
          fill="var(--color-accent)"
        />
      ))}
    </svg>
  );
}
