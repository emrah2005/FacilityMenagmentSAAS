"use client";

import { ActionForm } from "@/components/ui/action-form";
import {
  addExpense,
  assignContractor,
  createContractor,
  updateContractor,
} from "@/lib/contractors/actions";
import {
  contractorChoiceSchema,
  contractorSchema,
  expenseSchema,
  specialtySchema,
} from "@/lib/contractors/schemas";
import { useTexts } from "@/lib/i18n/client";

type Option = [value: string, name: string];

export function ContractorForm({
  target,
  values,
}: {
  target?: { id: string; version: string };
  values?: Record<
    | "name"
    | "contactName"
    | "phone"
    | "email"
    | "address"
    | "startsOn"
    | "endsOn"
    | "notes",
    string
  > & { specialties: string[] };
}) {
  const t = useTexts();
  const c = t.contractors;
  return (
    <ActionForm
      columns
      schema={contractorSchema(t)}
      action={
        target
          ? updateContractor.bind(null, target.id, target.version)
          : createContractor
      }
      submitLabel={target ? t.saveChanges : c.add}
      fields={[
        { name: "name", label: c.name, value: values?.name, wide: true },
        {
          name: "specialties",
          label: t.optional(c.specialty),
          type: "checks",
          options: specialtySchema.options.map((key): Option => [
            key,
            c.specialties[key],
          ]),
          value: values?.specialties,
          wide: true,
        },
        {
          name: "contactName",
          label: t.optional(c.contactName),
          value: values?.contactName,
        },
        {
          name: "phone",
          label: t.optional(c.phone),
          type: "tel",
          value: values?.phone,
        },
        {
          name: "email",
          label: t.optional(c.email),
          type: "email",
          value: values?.email,
        },
        {
          name: "address",
          label: t.optional(c.address),
          value: values?.address,
        },
        {
          name: "startsOn",
          label: t.optional(c.contractFrom),
          type: "date",
          value: values?.startsOn,
        },
        {
          name: "endsOn",
          label: t.optional(c.contractTo),
          type: "date",
          value: values?.endsOn,
        },
        {
          name: "notes",
          label: t.optional(c.notes),
          type: "textarea",
          value: values?.notes,
          wide: true,
        },
      ]}
    />
  );
}

export function ContractorChoiceForm({
  id,
  version,
  contractors,
  contractor,
}: {
  id: string;
  version: string;
  contractors: Option[];
  contractor: string;
}) {
  const t = useTexts();
  const c = t.contractors;
  return (
    <ActionForm
      schema={contractorChoiceSchema(t)}
      action={assignContractor.bind(null, id, version)}
      submitLabel={c.save}
      fields={[
        {
          name: "contractor",
          label: c.one,
          type: "select",
          options: [["", c.nobody], ...contractors],
          value: contractor,
        },
        // The database asks for a reason only when somebody else had the work.
        {
          name: "reason",
          label: contractor
            ? c.saveReason
            : t.optional(t.workOrders.notes.reason),
          type: "textarea",
        },
      ]}
    />
  );
}

export function ExpenseForm({
  owner,
  choices,
  chosen,
  today,
}: {
  owner: Parameters<typeof addExpense>[0];
  // The contractors of a work order, or the properties for a contractor.
  choices: Option[];
  chosen?: string | null;
  today: string;
}) {
  const t = useTexts();
  const e = t.expenses;
  return (
    <ActionForm
      columns
      schema={expenseSchema(t)}
      action={addExpense.bind(null, owner)}
      submitLabel={e.add}
      fields={[
        { name: "description", label: e.text, wide: true },
        { name: "amount", label: e.amount, hint: e.amountHint },
        { name: "spentOn", label: e.spentOn, type: "date", value: today },
        {
          name: "who",
          label: "contractor" in owner ? t.properties.one : t.contractors.one,
          type: "select",
          options: choices,
          value:
            choices.find(([id]) => id === chosen)?.[0] ?? choices[0]?.[0] ?? "",
        },
        { name: "invoice", label: t.optional(e.invoice) },
      ]}
    />
  );
}
