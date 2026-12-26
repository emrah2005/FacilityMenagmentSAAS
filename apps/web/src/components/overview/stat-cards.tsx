import type { Stat } from "./types";

export function StatCards({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="rounded-card border border-line bg-surface p-5"
        >
          <dt className="text-muted">{stat.label}</dt>
          <dd className="mt-2 text-2xl font-semibold tracking-tight">
            {stat.value}
          </dd>
          <dd className="mt-1 text-xs text-muted">{stat.note}</dd>
        </div>
      ))}
    </dl>
  );
}
