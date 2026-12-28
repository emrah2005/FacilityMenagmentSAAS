import { notFound } from "next/navigation";
import { PlanForm } from "@/components/maintenance/forms";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { planOptions } from "@/lib/maintenance/options";
import { findPlan } from "@/lib/maintenance/queries";
import { assetTarget } from "@/lib/maintenance/schemas";

export const generateMetadata = titleIn((t) => t.maintenance.edit);

export default async function EditPlanPage({
  params,
}: PageProps<"/maintenance/[id]/edit">) {
  const t = await getTexts();
  const { id } = await params;
  const { can } = await requireWorkspace();
  if (!can("maintenance.manage")) notFound();
  const plan = await findPlan(id);
  const { targets, departments, people, contractors } = await planOptions(
    t,
    plan.property_id,
    plan,
  );
  return (
    <div className="max-w-3xl">
      <BackLink href={`/maintenance/${id}`}>{plan.title}</BackLink>
      <PageHeader
        title={t.maintenance.edit}
        description={[plan.title, plan.property_name]
          .filter(Boolean)
          .join(" · ")}
      />
      <Card>
        <PlanForm
          target={{ id, version: plan.updated_at }}
          targets={targets}
          departments={departments}
          people={people}
          contractors={contractors}
          values={{
            title: plan.title,
            target: plan.asset_id
              ? assetTarget(plan.asset_id)
              : [plan.building_id, plan.space_id].filter(Boolean).join(":"),
            category: plan.category,
            priority: plan.priority,
            every: plan.every,
            firstDueOn: plan.first_due_on,
            daysAhead: String(plan.days_ahead),
            department: plan.department_id ?? "",
            person: plan.assignee_id ?? "",
            contractor: plan.contractor_id ?? "",
            instructions: plan.instructions ?? "",
          }}
        />
      </Card>
    </div>
  );
}
