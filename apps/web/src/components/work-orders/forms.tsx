"use client";

import { useState } from "react";
import { PhotoUpload } from "@/components/photos/photo-upload";
import { ActionForm } from "@/components/ui/action-form";
import { SelectField } from "@/components/ui/form";
import {
  addComment,
  addPhoto,
  createWorkOrder,
  updateWorkOrder,
} from "@/lib/work-orders/actions";
import { useTexts } from "@/lib/i18n/client";
import type { StaffTexts } from "@/lib/i18n/staff";
import { commentSchema, workOrderSchema } from "@/lib/work-orders/schemas";

export type PlaceOptions = [value: string, name: string][];

type Values = Record<
  | "title"
  | "category"
  | "priority"
  | "location"
  | "asset"
  | "dueOn"
  | "description",
  string
>;

const fields = (
  t: StaffTexts,
  places: PlaceOptions,
  assets: PlaceOptions,
  values?: Partial<Values>,
) => [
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
    name: "asset" as const,
    label: t.optional(t.assets.forWork),
    type: "select" as const,
    options: [["", t.assets.noneForWork] as [string, string], ...assets],
    value: values?.asset,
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
  assets,
  values,
}: {
  propertyId: string;
  places: PlaceOptions;
  assets: PlaceOptions;
  values?: Partial<Values>;
}) {
  const t = useTexts();
  return (
    <ActionForm
      columns
      schema={workOrderSchema(t)}
      action={createWorkOrder.bind(null, propertyId)}
      submitLabel={t.workOrders.add}
      fields={fields(t, places, assets, values)}
    />
  );
}

export function EditWorkOrderForm({
  id,
  version,
  places,
  assets,
  values,
}: {
  id: string;
  version: string;
  places: PlaceOptions;
  assets: PlaceOptions;
  values: Values;
}) {
  const t = useTexts();
  return (
    <ActionForm
      columns
      schema={workOrderSchema(t)}
      action={updateWorkOrder.bind(null, id, version)}
      submitLabel={t.saveChanges}
      fields={fields(t, places, assets, values)}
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

export function PhotoForm({
  id,
  hasReporter,
}: {
  id: string;
  hasReporter: boolean;
}) {
  const t = useTexts();
  const [visibility, setVisibility] = useState("staff");
  return (
    <div className="space-y-4">
      {hasReporter && (
        <SelectField
          label={t.workOrders.photos.whoSees}
          options={t.workOrders.visibilities}
          value={visibility}
          onChange={(event) => setVisibility(event.target.value)}
        />
      )}
      <PhotoUpload
        texts={{ ...t.workOrders.photos, offline: t.offline }}
        action={addPhoto.bind(null, id, visibility)}
      />
    </div>
  );
}
