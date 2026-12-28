"use client";

import { ActionForm } from "@/components/ui/action-form";
import { useTexts } from "@/lib/i18n/client";
import { createPlan, updatePlan } from "@/lib/maintenance/actions";
import { planSchema } from "@/lib/maintenance/schemas";

type Options = [value: string, name: string][];

export type PlanValues = Record<
  | "title"
  | "target"
  | "category"
  | "priority"
  | "every"
  | "firstDueOn"
  | "daysAhead"
  | "department"
  | "person"
  | "contractor"
  | "instructions",
  string
>;

export function PlanForm({
  target,
  targets,
  departments,
  people,
  contractors,
  values,
}: {
  target: { id: string; version: string } | { property: string };
  // Places and equipment in one list.
  targets: Options;
  departments: Options;
  people: Options;
  contractors: Options;
  values?: Partial<PlanValues>;
}) {
  const t = useTexts();
  const m = t.maintenance;
  return (
    <ActionForm
      columns
      schema={planSchema(t)}
      action={
        "id" in target
          ? updatePlan.bind(null, target.id, target.version)
          : createPlan.bind(null, target.property)
      }
      submitLabel={"id" in target ? t.saveChanges : m.add}
      fields={[
        { name: "title", label: m.what, value: values?.title, wide: true },
        {
          name: "target",
          label: m.target,
          type: "select",
          options: targets,
          value: values?.target,
          wide: true,
        },
        {
          name: "every",
          label: m.every,
          type: "select",
          options: m.frequencies,
          value: values?.every ?? "monthly",
        },
        {
          name: "firstDueOn",
          label: m.firstDue,
          hint: m.firstDueHint,
          type: "date",
          value: values?.firstDueOn,
        },
        {
          name: "daysAhead",
          label: m.daysAhead,
          hint: m.daysAheadHint,
          type: "number",
          value: values?.daysAhead ?? "0",
          wide: true,
        },
        {
          name: "category",
          label: t.workOrders.category,
          type: "select",
          options: t.workOrders.categories,
          value: values?.category ?? "other",
        },
        {
          name: "priority",
          label: t.workOrders.priority,
          type: "select",
          options: t.workOrders.priorities,
          value: values?.priority ?? "normal",
        },
        {
          name: "department",
          label: t.optional(t.departments.one),
          type: "select",
          options: [["", t.notSet], ...departments],
          value: values?.department,
        },
        {
          name: "person",
          label: t.optional(m.person),
          hint: m.personHint,
          type: "select",
          options: [["", t.notSet], ...people],
          value: values?.person,
        },
        {
          name: "contractor",
          label: t.optional(m.contractor),
          type: "select",
          options: [["", t.contractors.nobody], ...contractors],
          value: values?.contractor,
        },
        {
          name: "instructions",
          label: t.optional(m.instructions),
          type: "textarea",
          value: values?.instructions,
          wide: true,
        },
      ]}
    />
  );
}
