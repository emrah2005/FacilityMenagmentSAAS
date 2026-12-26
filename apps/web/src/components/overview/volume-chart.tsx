import { Card, CardHeader } from "@/components/ui/card";
import type { DayVolume } from "./types";

const series = [
  { key: "received", label: "Received", color: "bg-series-1" },
  { key: "resolved", label: "Resolved", color: "bg-series-2" },
] as const;

export function VolumeChart({ days }: { days: DayVolume[] }) {
  const highest = Math.max(
    ...days.flatMap((day) => [day.received, day.resolved]),
    1,
  );
  // The axis ends on a multiple of four so that all five labels are whole numbers.
  const top = Math.ceil(highest / 4) * 4;
  const ticks = [4, 3, 2, 1, 0].map((step) => (top / 4) * step);

  return (
    <Card>
      <CardHeader
        title="Work order volume"
        description="Received and resolved, last 7 days"
      >
        <ul className="flex gap-4 text-xs text-muted">
          {series.map(({ key, label, color }) => (
            <li key={key} className="flex items-center gap-1.5">
              <span className={`size-2.5 rounded-xs ${color}`} aria-hidden />
              {label}
            </li>
          ))}
        </ul>
      </CardHeader>

      <div className="flex gap-3" aria-hidden>
        <div className="flex h-52 flex-col justify-between text-right text-xs text-muted tabular-nums">
          {ticks.map((tick) => (
            <span key={tick} className="h-0 -translate-y-2">
              {tick}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          <div className="absolute inset-x-0 top-0 flex h-52 flex-col justify-between">
            {ticks.map((tick) => (
              <span key={tick} className="h-px bg-line" />
            ))}
          </div>
          <div className="relative flex">
            {days.map((day) => (
              <div key={day.day} className="group relative flex-1">
                <div className="flex h-52 items-end justify-center gap-0.5 rounded-t-control group-hover:bg-primary-soft/60">
                  {series.map(({ key, color }) => (
                    <span
                      key={key}
                      className={`w-1/4 max-w-5 rounded-t ${color}`}
                      style={{ height: `${(day[key] / top) * 100}%` }}
                    />
                  ))}
                </div>
                <p className="mt-2 text-center text-xs text-muted">{day.day}</p>
                <div className="pointer-events-none absolute -top-2 left-1/2 z-10 hidden -translate-x-1/2 rounded-control bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-white group-hover:block">
                  {day.received} received, {day.resolved} resolved
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <table className="sr-only">
        <caption>Work orders received and resolved per day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Received</th>
            <th scope="col">Resolved</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.day}>
              <th scope="row">{day.day}</th>
              <td>{day.received}</td>
              <td>{day.resolved}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
