"use client";

import { useState } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { ShareLink } from "@/components/ui/share-link";
import type { ActionResult } from "@/lib/action-result";
import {
  addAbsence,
  addDepartment,
  inviteEmployee,
  createEmployee,
  renameDepartment,
  updateEmployee,
} from "@/lib/employees/actions";
import {
  absenceSchema,
  accessSchema,
  departmentSchema,
  employeeSchema,
} from "@/lib/employees/schemas";
import { useTexts } from "@/lib/i18n/client";

type Options = [id: string, name: string][];

export function EmployeeForm({
  target,
  departments,
  several,
  values,
}: {
  // Empty for a new employee.
  target?: { id: string; version: string };
  departments: Options;
  several: boolean;
  values?: Record<
    "name" | "email" | "phone" | "jobTitle" | "skills" | "availability",
    string
  > & { departments: string[] };
}) {
  const t = useTexts();
  const e = t.employees;
  return (
    <ActionForm
      columns
      schema={employeeSchema(t, several)}
      action={
        target
          ? updateEmployee.bind(null, target.id, target.version)
          : createEmployee
      }
      submitLabel={target ? t.saveChanges : e.add}
      fields={[
        { name: "name", label: e.name, value: values?.name, wide: true },
        {
          name: "email",
          label: t.optional(e.email),
          type: "email",
          value: values?.email,
        },
        {
          name: "phone",
          label: t.optional(e.phone),
          type: "tel",
          value: values?.phone,
        },
        {
          name: "jobTitle",
          label: t.optional(e.jobTitle),
          value: values?.jobTitle,
        },
        {
          name: "availability",
          label: e.availability,
          type: "select",
          options: { "": t.notSet, ...e.availabilities },
          value: values?.availability,
          hint: e.availabilityHint,
        },
        {
          name: "skills",
          label: t.optional(e.skills),
          value: values?.skills,
          hint: e.skillsHint,
          wide: true,
        },
        {
          name: "departments",
          label: t.departments.title,
          type: "checks",
          options: departments,
          value: values?.departments,
          hint: several ? undefined : t.departments.single,
          wide: true,
        },
      ]}
    />
  );
}

export function InviteForm({
  id,
  company,
  hasInvitation,
  ...access
}: {
  id: string;
  company: string;
  hasInvitation: boolean;
} & Pick<Parameters<typeof AccessForm>[0], "roles" | "properties" | "values">) {
  const e = useTexts().employees;
  const [link, setLink] = useState<string>();
  return (
    <div className="grid gap-4">
      {/* A withdrawn link must not be sent. */}
      {link && hasInvitation && (
        <ShareLink
          link={link}
          title={e.inviteSubject(company)}
          text={e.inviteText(company)}
          hint={e.linkOnce}
        />
      )}
      <AccessForm
        {...access}
        submitLabel={hasInvitation ? e.inviteAgain : e.invite}
        action={async (values) => {
          setLink(undefined);
          const result = await inviteEmployee(id, values);
          setLink(result.link);
          return result;
        }}
      />
    </div>
  );
}

export function AccessForm({
  action,
  submitLabel,
  roles,
  properties,
  values,
}: {
  action: (values: unknown) => Promise<ActionResult>;
  submitLabel?: string;
  roles: Options;
  properties: Options;
  values: { role: string; scope: string; properties: string[] };
}) {
  const t = useTexts();
  const e = t.employees;
  return (
    <ActionForm
      columns
      schema={accessSchema(t)}
      action={action}
      submitLabel={submitLabel ?? e.saveAccess}
      fields={[
        {
          name: "role",
          label: e.role,
          type: "select",
          options: roles,
          value: values.role,
        },
        {
          name: "scope",
          label: e.scope,
          type: "select",
          options: e.scopes,
          value: values.scope,
        },
        {
          name: "properties",
          label: e.chosenProperties,
          type: "checks",
          options: properties,
          value: values.properties,
          hint: e.chosenHint,
          wide: true,
        },
      ]}
    />
  );
}

export function AbsenceForm({ id }: { id: string }) {
  const t = useTexts();
  return (
    <ActionForm
      columns
      schema={absenceSchema(t)}
      action={addAbsence.bind(null, id)}
      submitLabel={t.employees.addAbsence}
      fields={[
        { name: "from", label: t.employees.from, type: "date" },
        { name: "to", label: t.employees.to, type: "date" },
      ]}
    />
  );
}

export function DepartmentForm({
  department,
}: {
  department?: { id: string; name: string };
}) {
  const t = useTexts();
  return (
    <ActionForm
      schema={departmentSchema(t)}
      action={
        department ? renameDepartment.bind(null, department.id) : addDepartment
      }
      submitLabel={department ? t.departments.rename : t.departments.add}
      fields={[
        {
          name: "name",
          label: t.departments.name,
          value: department?.name,
        },
      ]}
    />
  );
}
