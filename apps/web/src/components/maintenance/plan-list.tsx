import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatDate, placeName } from "@/components/work-orders/format";
import { getTexts } from "@/lib/i18n/server";
import type { StaffTexts } from "@/lib/i18n/staff";
import type { Plan } from "@/lib/maintenance/queries";

export function PlanBadges({ t, plan }: { t: StaffTexts; plan: Plan }) {
  const m = t.maintenance;
  return (
    <>
      {plan.is_overdue && <Badge tone="danger">{m.overdue}</Badge>}
      {!plan.is_active && <Badge tone="neutral">{m.paused}</Badge>}
      {!plan.asset_is_active && <Badge tone="neutral">{m.equipmentOff}</Badge>}
    </>
  );
}

export async function PlanList({ plans }: { plans: Plan[] }) {
  const t = await getTexts();
  const m = t.maintenance;
  return (
    <ul className="divide-y divide-line">
      {plans.map((plan) => (
        <li key={plan.id}>
          <Link
            href={`/maintenance/${plan.id}`}
            className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 hover:text-primary"
          >
            <span className="min-w-0">
              <span className="block font-medium break-words">
                {plan.title}
              </span>
              <span className="block break-words text-muted">
                {[
                  m.frequencies[plan.every],
                  plan.asset_name,
                  plan.property_name,
                  placeName(t, plan),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <span className="flex flex-wrap items-center gap-2">
              {(plan.is_active || plan.open_work_order_id) && (
                <span className="text-muted">
                  {plan.open_number
                    ? `WO-${plan.open_number}, ${t.workOrders.due}`
                    : m.nextDue}{" "}
                  {formatDate(t, plan.due_on)}
                </span>
              )}
              <PlanBadges t={t} plan={plan} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
