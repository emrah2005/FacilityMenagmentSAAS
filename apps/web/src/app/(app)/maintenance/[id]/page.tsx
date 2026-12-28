import Link from "next/link";
import { notFound } from "next/navigation";
import { PlanBadges } from "@/components/maintenance/plan-list";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Fact } from "@/components/ui/fact";
import { Notice } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import { formatDate, placeName } from "@/components/work-orders/format";
import { WorkOrderList } from "@/components/work-orders/work-order-list";
import { requireWorkspace } from "@/lib/auth/session";
import { listContractorChoices } from "@/lib/contractors/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { setPlanActive } from "@/lib/maintenance/actions";
import { addDays, findPlan } from "@/lib/maintenance/queries";
import { listWorkOf } from "@/lib/work-orders/queries";
import { priorityTones } from "@/lib/work-orders/schemas";

export const generateMetadata = titleIn((t) => t.maintenance.one);

export default async function PlanPage({
  params,
  searchParams,
}: PageProps<"/maintenance/[id]">) {
  const t = await getTexts();
  const m = t.maintenance;
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const { can } = await requireWorkspace();
  if (!can("maintenance.read")) notFound();
  const plan = await findPlan(id);
  const [work, contractors] = await Promise.all([
    listWorkOf("maintenance_plan_id", id),
    plan.contractor_id ? listContractorChoices() : [],
  ]);
  const contractorIsOff =
    plan.contractor_id !== null &&
    !contractors.some(([contractor]) => contractor === plan.contractor_id);
  const runs = plan.is_active && plan.asset_is_active;

  return (
    <>
      <BackLink href="/maintenance">{m.title}</BackLink>
      <SavedNotice saved={saved} />
      <PageHeader
        title={plan.title}
        description={[
          m.frequencies[plan.every],
          plan.asset_name,
          plan.property_name,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {can("maintenance.manage") && (
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/maintenance/${id}/edit`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t.edit}
            </Link>
            {plan.is_active ? (
              <ConfirmButton
                label={m.pause}
                title={m.pauseTitle(plan.title)}
                description={m.pauseText}
                action={setPlanActive.bind(null, id, false)}
              />
            ) : (
              <ConfirmButton
                label={m.resume}
                title={m.resumeTitle(plan.title)}
                description={m.resumeText}
                danger={false}
                action={setPlanActive.bind(null, id, true)}
              />
            )}
          </div>
        )}
      </PageHeader>

      <div className="mb-6 flex flex-wrap gap-2">
        <Badge tone={priorityTones[plan.priority]}>
          {t.workOrders.priorities[plan.priority]}
        </Badge>
        <PlanBadges t={t} plan={plan} />
      </div>
      {(!plan.is_approved || contractorIsOff) && (
        <div className="mb-4 grid gap-3">
          {!plan.is_approved && (
            <Notice tone="warning">{m.needsApproval}</Notice>
          )}
          {contractorIsOff && <Notice tone="warning">{m.contractorOff}</Notice>}
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={m.details} />
          <dl className="grid gap-4 sm:grid-cols-2">
            {runs && (
              <Fact label={m.nextDue}>
                {formatDate(t, plan.next_due_on)}
                <span className="mt-0.5 block text-xs text-muted">
                  {m.creates(
                    formatDate(t, addDays(plan.next_due_on, -plan.days_ahead)),
                  )}
                </span>
              </Fact>
            )}
            {plan.open_work_order_id && (
              <Fact label={m.openWork}>
                <Link
                  href={`/work-orders/${plan.open_work_order_id}`}
                  className="text-primary hover:underline"
                >
                  WO-{plan.open_number}
                </Link>
                {runs && (
                  <span className="mt-0.5 block text-xs text-muted">
                    {m.waitsForOpen}
                  </span>
                )}
              </Fact>
            )}
            <Fact label={t.assets.one}>
              {plan.asset_id ? (
                <Link
                  href={`/assets/${plan.asset_id}`}
                  className="text-primary hover:underline"
                >
                  {plan.asset_name}
                </Link>
              ) : (
                t.assets.noneForWork
              )}
            </Fact>
            {!plan.asset_id && (
              <Fact label={t.workOrders.place}>
                {placeName(t, plan) ||
                  (plan.building_id
                    ? t.places.wholeBuilding
                    : t.places.wholeProperty)}
              </Fact>
            )}
            <Fact label={t.workOrders.category}>
              {t.workOrders.categories[plan.category]}
            </Fact>
            <Fact label={m.firstDue}>{formatDate(t, plan.first_due_on)}</Fact>
            <Fact label={t.departments.one}>
              {plan.department_name ?? t.notSet}
            </Fact>
            <Fact label={m.person}>{plan.assignee_name ?? t.notSet}</Fact>
            <Fact label={m.contractor}>
              {plan.contractor_name && can("contractors.read") ? (
                <Link
                  href={`/contractors/${plan.contractor_id}`}
                  className="text-primary hover:underline"
                >
                  {plan.contractor_name}
                </Link>
              ) : (
                (plan.contractor_name ?? t.contractors.nobody)
              )}
            </Fact>
          </dl>
        </Card>
        <Card>
          <CardHeader title={m.instructions} />
          <p className="break-words whitespace-pre-line">
            {plan.instructions ?? (
              <span className="text-muted">{m.noInstructions}</span>
            )}
          </p>
        </Card>
        <Card className="lg:col-span-full">
          <CardHeader
            title={m.history}
            description={
              work.total > work.rows.length
                ? t.assets.latest(work.rows.length, work.total)
                : undefined
            }
          />
          {work.rows.length === 0 ? (
            <p className="text-muted">{m.noHistory}</p>
          ) : (
            <WorkOrderList rows={work.rows} />
          )}
        </Card>
      </div>
    </>
  );
}
