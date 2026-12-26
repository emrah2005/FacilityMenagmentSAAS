import { Card, CardHeader } from "@/components/ui/card";
import type { Activity } from "./types";

export function TeamActivity({ items }: { items: Activity[] }) {
  return (
    <Card>
      <CardHeader title="Team activity" />
      <ul className="space-y-4">
        {items.map((item) => (
          <li key={item.id} className="flex gap-3">
            <span
              className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
              aria-hidden
            />
            <div>
              <p>{item.text}</p>
              <p className="text-xs text-muted">{item.time}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
