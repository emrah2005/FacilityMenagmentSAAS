import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { getTexts } from "@/lib/i18n/server";
import type { PriorityCount } from "./types";

export async function PriorityBreakdown({
  priorities,
}: {
  priorities: PriorityCount[];
}) {
  const t = await getTexts();
  const total = priorities.reduce((sum, item) => sum + item.count, 0);
  return (
    <Card>
      <CardHeader
        title={t.workOrders.priority}
        description={t.overview.openCount(total)}
      />
      <ul className="space-y-4">
        {priorities.map(({ label, count, tone }) => (
          <li key={label}>
            <div className="mb-1.5 flex items-center justify-between">
              <Badge tone={tone}>{label}</Badge>
              <span className="font-medium tabular-nums">{count}</span>
            </div>
            <div className="h-2 rounded-full bg-neutral-soft" aria-hidden>
              <div
                className="h-full rounded-full bg-series-1"
                style={{ width: `${total ? (count / total) * 100 : 0}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
