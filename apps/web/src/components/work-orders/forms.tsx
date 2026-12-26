"use client";

import { ActionForm } from "@/components/ui/action-form";
import {
  addComment,
  assignWorkOrder,
  createWorkOrder,
  updateWorkOrder,
} from "@/lib/work-orders/actions";
import { useTexts } from "@/lib/i18n/client";
import type { StaffTexts } from "@/lib/i18n/staff";
import {
  assignSchema,
  commentSchema,
  workOrderSchema,
} from "@/lib/work-orders/schemas";

export type PlaceOptions = [value: string, name: string][];

type Values = Record<
  "title" | "category" | "priority" | "location" | "dueOn" | "description",
  string
>;

const fields = (t: StaffTexts, places: PlaceOptions, values?: Values) => [
  {
    name: "title" as const,
    label: t.workOrders.what,
    value: values?.title,
    wide: true,
  },
  {
    name: "location" as const,
    label: t.workOrders.where,
    type: "select" as const,
    options: places,
    value: values?.location,
  },
  {
    name: "category" as const,
    label: t.workOrders.category,
    type: "select" as const,
    options: t.workOrders.categories,
    value: values?.category ?? "other",
  },
  {
    name: "priority" as const,
    label: t.workOrders.priority,
    type: "select" as const,
    options: t.workOrders.priorities,
    value: values?.priority ?? "normal",
  },
  {
    name: "dueOn" as const,
    label: t.optional(t.workOrders.dueDate),
    type: "date" as const,
    value: values?.dueOn,
  },
  {
    name: "description" as const,
    label: t.optional(t.workOrders.details),
    type: "textarea" as const,
    value: values?.description,
    wide: true,
  },
];

export function CreateWorkOrderForm({
  propertyId,
  places,
}: {
  propertyId: string;
  places: PlaceOptions;
}) {
  const t = useTexts();
  return (
    <ActionForm
      columns
      schema={workOrderSchema(t)}
      action={createWorkOrder.bind(null, propertyId)}
      submitLabel={t.workOrders.add}
      fields={fields(t, places)}
    />
  );
}

export function EditWorkOrderForm({
  id,
  places,
  values,
}: {
  id: string;
  places: PlaceOptions;
  values: Values;
}) {
  const t = useTexts();
  return (
    <ActionForm
      columns
      schema={workOrderSchema(t)}
      action={updateWorkOrder.bind(null, id)}
      submitLabel={t.saveChanges}
      fields={fields(t, places, values)}
    />
  );
}

export function AssignForm({
  id,
  people,
  current,
}: {
  id: string;
  people: [id: string, name: string][];
  current: string;
}) {
  const t = useTexts();
  return (
    <ActionForm
      schema={assignSchema(t)}
      action={assignWorkOrder.bind(null, id)}
      submitLabel={current ? t.workOrders.changePerson : t.workOrders.assign}
      fields={[
        {
          name: "member",
          label: t.workOrders.person,
          type: "select",
          options: [["", t.workOrders.choosePerson], ...people],
          value: people.some(([person]) => person === current) ? current : "",
        },
      ]}
    />
  );
}

export function CommentForm({
  id,
  hasReporter,
}: {
  id: string;
  hasReporter: boolean;
}) {
  const t = useTexts();
  return (
    <ActionForm
      schema={commentSchema(t)}
      action={addComment.bind(null, id)}
      submitLabel={t.workOrders.addMessage}
      fields={[
        { name: "body", label: t.workOrders.message, type: "textarea" },
        {
          name: "visibility",
          label: t.workOrders.whoReads,
          type: "select",
          options: hasReporter
            ? t.workOrders.visibilities
            : { staff: t.workOrders.visibilities.staff },
          value: "staff",
        },
      ]}
    />
  );
}
