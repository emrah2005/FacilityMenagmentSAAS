import Link from "next/link";
import { notFound } from "next/navigation";
import { DepartmentForm } from "@/components/employees/forms";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import { requireWorkspace } from "@/lib/auth/session";
import {
  setDepartmentActive,
  setSeveralDepartments,
} from "@/lib/employees/actions";
import {
  allowsSeveralDepartments,
  listDepartments,
} from "@/lib/employees/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.departments.title);

export default async function DepartmentsPage({
  searchParams,
}: PageProps<"/departments">) {
  const t = await getTexts();
  const d = t.departments;
  const { saved } = await searchParams;
  const { can } = await requireWorkspace();
  if (!can("members.read")) notFound();
  const [departments, several] = await Promise.all([
    listDepartments(),
    allowsSeveralDepartments(),
  ]);
  const canManage = can("members.manage");

  return (
    <div className="max-w-3xl">
      <BackLink href="/employees">{t.employees.title}</BackLink>
      <SavedNotice saved={saved} />
      <PageHeader title={d.title} description={d.description} />

      <Card className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p>{several ? d.several : d.single}</p>
        {can("company.manage") && (
          <ConfirmButton
            label={several ? d.allowOne : d.allowSeveral}
            title={d.changeRule}
            description={d.changeRuleText}
            danger={false}
            action={setSeveralDepartments.bind(null, !several)}
          />
        )}
      </Card>

      {canManage && (
        <Card className="mb-4">
          <CardHeader title={d.add} />
          <DepartmentForm />
        </Card>
      )}

      <Card className="py-1">
        <ul className="divide-y divide-line">
          {departments.map((department) => (
            <li key={department.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={`/employees?department=${department.id}`}
                    className="font-medium break-words hover:text-primary"
                  >
                    {department.name}
                  </Link>
                  <p className="text-muted">
                    {t.employees.count(department.employees)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Badge tone={department.is_active ? "success" : "neutral"}>
                    {department.is_active ? d.active : d.off}
                  </Badge>
                  {canManage && (
                    <ConfirmButton
                      label={department.is_active ? d.switchOff : d.switchOn}
                      title={(department.is_active
                        ? d.switchOffTitle
                        : d.switchOnTitle)(department.name)}
                      description={
                        department.is_active ? d.switchOffText : d.switchOnText
                      }
                      danger={department.is_active}
                      action={setDepartmentActive.bind(
                        null,
                        department.id,
                        !department.is_active,
                      )}
                    />
                  )}
                </div>
              </div>
              {canManage && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-primary">
                    {d.rename}
                  </summary>
                  <div className="mt-3 max-w-md">
                    <DepartmentForm department={department} />
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
