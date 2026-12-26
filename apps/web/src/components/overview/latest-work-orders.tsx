import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import type { WorkOrderRow } from "./types";

export function LatestWorkOrders({ rows }: { rows: WorkOrderRow[] }) {
  return (
    <Card>
      <CardHeader
        title="Latest work orders"
        description="Newest reports across all properties"
      />
      <div
        className="-mx-5 overflow-x-auto px-5"
        tabIndex={0}
        role="region"
        aria-label="Latest work orders"
      >
        <table className="w-full min-w-[40rem] text-left">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              <th scope="col" className="pb-2.5 font-medium">
                Work order
              </th>
              <th scope="col" className="pb-2.5 font-medium">
                Property
              </th>
              <th scope="col" className="pb-2.5 font-medium">
                Priority
              </th>
              <th scope="col" className="pb-2.5 font-medium">
                Status
              </th>
              <th scope="col" className="pb-2.5 font-medium">
                Assigned to
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.number}>
                <td className="py-3 pr-4">
                  <p className="font-medium">{row.title}</p>
                  <p className="text-xs text-muted">{row.number}</p>
                </td>
                <td className="py-3 pr-4">{row.property}</td>
                <td className="py-3 pr-4">
                  <Badge tone={row.priority.tone}>{row.priority.label}</Badge>
                </td>
                <td className="py-3 pr-4">
                  <Badge tone={row.status.tone}>{row.status.label}</Badge>
                </td>
                <td className="py-3">
                  {row.assignee ?? (
                    <span className="text-muted">Nobody yet</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
