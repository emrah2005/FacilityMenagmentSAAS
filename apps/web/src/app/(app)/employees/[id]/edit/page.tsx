import { notFound } from "next/navigation";
import { EmployeeForm } from "@/components/employees/forms";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireWorkspace } from "@/lib/auth/session";
import {
  allowsSeveralDepartments,
  findEmployee,
  listDepartments,
} from "@/lib/employees/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.employees.edit);

export default async function EditEmployeePage({
  params,
}: PageProps<"/employees/[id]/edit">) {
  const t = await getTexts();
  const { id } = await params;
  const { can } = await requireWorkspace();
  if (!can("members.manage")) notFound();
  const [employee, departments, several] = await Promise.all([
    findEmployee(id),
    listDepartments(),
    allowsSeveralDepartments(),
  ]);
  const own = employee.departments.map((department) => department.id);
  return (
    <div className="max-w-3xl">
      <BackLink href={`/employees/${id}`}>{employee.full_name}</BackLink>
      <PageHeader title={t.employees.edit} description={employee.full_name} />
      <Card>
        <EmployeeForm
          target={{ id, version: employee.updated_at }}
          several={several}
          // One that was switched off stays visible for the people in it.
          departments={departments
            .filter(({ id, is_active }) => is_active || own.includes(id))
            .map(({ id, name }) => [id, name])}
          values={{
            name: employee.full_name,
            email: employee.email ?? "",
            phone: employee.phone ?? "",
            jobTitle: employee.job_title ?? "",
            skills: employee.skills.join(", "),
            availability: employee.availability ?? "",
            departments: own,
          }}
        />
      </Card>
    </div>
  );
}
