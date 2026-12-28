import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { getTexts } from "@/lib/i18n/server";
import type { WorkOrder } from "@/lib/work-orders/queries";
import { priorityTones, statusTones } from "@/lib/work-orders/schemas";
import { cn } from "@/lib/utils";
import { formatDate, placeName } from "./format";

export async function WorkOrderList({
  rows,
  withDetails = false,
}: {
  rows: WorkOrder[];
  withDetails?: boolean;
}) {
  const t = await getTexts();
  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            href={`/work-orders/${row.id}`}
            className="group flex flex-col gap-2 py-3.5 lg:flex-row lg:items-center lg:gap-6"
          >
            <div className="min-w-0 flex-1">
              <p className="font-medium break-words group-hover:text-primary">
                {row.title}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {[`WO-${row.number}`, row.property_name, placeName(t, row)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {withDetails && row.description && (
                <p className="mt-1.5 line-clamp-2 break-words">
                  {row.description}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2 lg:w-64">
              <Badge tone={priorityTones[row.priority]}>
                {t.workOrders.priorities[row.priority]}
              </Badge>
              <Badge tone={statusTones[row.status]}>
                {t.workOrders.statuses[row.status]}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-x-4 text-xs lg:w-44 lg:flex-col">
              {(row.assignee_name || !row.contractor_name) && (
                <span className={row.assignee_name ? undefined : "text-muted"}>
                  {row.assignee_name ?? t.workOrders.nobodyAssigned}
                </span>
              )}
              {row.contractor_name && <span>{row.contractor_name}</span>}
              {row.department_name && (
                <span className="text-muted">{row.department_name}</span>
              )}
              {row.due_on && (
                <span
                  className={cn(
                    row.is_overdue ? "font-medium text-danger" : "text-muted",
                  )}
                >
                  {row.is_overdue
                    ? t.workOrders.overdueSince
                    : t.workOrders.due}{" "}
                  {formatDate(t, row.due_on)}
                </span>
              )}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
