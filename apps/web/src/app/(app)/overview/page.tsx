import Link from "next/link";
import { PriorityBreakdown } from "@/components/overview/priority-breakdown";
import { StatCards } from "@/components/overview/stat-cards";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { WorkOrderList } from "@/components/work-orders/work-order-list";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { countRecords } from "@/lib/properties/queries";
import {
  countOpenWorkOrders,
  listFilterSchema,
  listWorkOrders,
} from "@/lib/work-orders/queries";
import { priorityTones } from "@/lib/work-orders/schemas";

export const generateMetadata = titleIn((t) => t.overview.title);

export default async function OverviewPage() {
  const t = await getTexts();
  const { organization, can } = await requireWorkspace();
  const seesWork = can("work_orders.read") || can("work_orders.work");
  const [counts, work, latest] = await Promise.all([
    countRecords(),
    seesWork ? countOpenWorkOrders() : null,
    seesWork ? listWorkOrders(listFilterSchema.parse({}), 5) : null,
  ]);
  const empty = counts.properties + counts.buildings === 0;
  return (
    <>
      <PageHeader
        title={t.overview.title}
        description={t.overview.description(organization.name)}
      />
      {empty ? (
        <EmptyState title={t.overview.readyTitle}>
          {can("properties.manage") ? (
            <>
              <p>{t.overview.ready}</p>
              <Link
                href="/properties/new"
                className={buttonVariants({ className: "mt-4" })}
              >
                {t.properties.add}
              </Link>
            </>
          ) : (
            t.overview.readyStaff
          )}
        </EmptyState>
      ) : (
        <div className="grid gap-4">
          <StatCards
            stats={[
              ...(work
                ? [
                    {
                      label: t.overview.open,
                      value: String(work.open),
                      note: t.overview.mine(work.mine),
                    },
                    {
                      label: t.overview.overdue,
                      value: String(work.overdue),
                      note: t.overview.overdueNote,
                    },
                  ]
                : []),
              {
                label: t.overview.activeProperties,
                value: String(counts.properties),
                note: t.overview.buildings(counts.buildings),
              },
              {
                label: t.overview.units,
                value: String(counts.units),
                note: t.overview.allProperties,
              },
            ]}
          />
          {work && latest && (
            <div className="grid items-start gap-4 xl:grid-cols-3">
              <Card className="xl:col-span-2">
                <CardHeader title={t.overview.latest}>
                  <Link
                    href="/work-orders"
                    className="text-primary hover:underline"
                  >
                    {t.overview.seeAll}
                  </Link>
                </CardHeader>
                {latest.workOrders.length === 0 ? (
                  <p className="text-muted">{t.overview.noneOpen}</p>
                ) : (
                  <WorkOrderList rows={latest.workOrders} />
                )}
              </Card>
              <PriorityBreakdown
                priorities={work.byPriority.map(({ priority, count }) => ({
                  label: t.workOrders.priorities[priority],
                  count,
                  tone: priorityTones[priority],
                }))}
              />
            </div>
          )}
        </div>
      )}
    </>
  );
}
