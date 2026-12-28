import { notFound } from "next/navigation";
import { EmployeeForm } from "@/components/employees/forms";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireWorkspace } from "@/lib/auth/session";
import {
  allowsSeveralDepartments,
  listDepartments,
} from "@/lib/employees/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.employees.add);

export default async function NewEmployeePage() {
  const t = await getTexts();
  const { can } = await requireWorkspace();
  if (!can("members.manage")) notFound();
  const [departments, several] = await Promise.all([
    listDepartments(),
    allowsSeveralDepartments(),
  ]);
  return (
    <div className="max-w-3xl">
      <BackLink href="/employees">{t.employees.title}</BackLink>
      <PageHeader title={t.employees.add} description={t.employees.addText} />
      <Card>
        <EmployeeForm
          several={several}
          departments={departments
            .filter((department) => department.is_active)
            .map(({ id, name }) => [id, name])}
        />
      </Card>
    </div>
  );
}
