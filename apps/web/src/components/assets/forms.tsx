"use client";

import { ActionForm } from "@/components/ui/action-form";
import type { PlaceOptions } from "@/components/work-orders/forms";
import { createAsset, updateAsset } from "@/lib/assets/actions";
import { assetSchema } from "@/lib/assets/schemas";
import { useTexts } from "@/lib/i18n/client";

export function AssetForm({
  target,
  places,
  contractors,
  values,
}: {
  target: { id: string; version: string } | { property: string };
  places: PlaceOptions;
  contractors: [string, string][];
  values?: Record<
    | "name"
    | "category"
    | "location"
    | "contractor"
    | "manufacturer"
    | "model"
    | "serialNumber"
    | "installedOn"
    | "warrantyUntil"
    | "lastMaintainedOn"
    | "notes",
    string
  >;
}) {
  const t = useTexts();
  const a = t.assets;
  return (
    <ActionForm
      columns
      schema={assetSchema(t)}
      action={
        "id" in target
          ? updateAsset.bind(null, target.id, target.version)
          : createAsset.bind(null, target.property)
      }
      submitLabel={"id" in target ? t.saveChanges : a.add}
      fields={[
        {
          name: "name",
          label: a.name,
          hint: a.nameHint,
          value: values?.name,
          wide: true,
        },
        {
          name: "category",
          label: a.category,
          type: "select",
          options: a.categories,
          value: values?.category ?? "elevator",
        },
        {
          name: "location",
          label: t.workOrders.place,
          type: "select",
          options: places,
          value: values?.location,
        },
        {
          name: "manufacturer",
          label: t.optional(a.manufacturer),
          value: values?.manufacturer,
        },
        { name: "model", label: t.optional(a.model), value: values?.model },
        {
          name: "serialNumber",
          label: t.optional(a.serialNumber),
          value: values?.serialNumber,
        },
        {
          name: "contractor",
          label: t.optional(a.contractor),
          type: "select",
          options: [["", t.notSet], ...contractors],
          value: values?.contractor,
        },
        {
          name: "installedOn",
          label: t.optional(a.installedOn),
          type: "date",
          value: values?.installedOn,
        },
        {
          name: "warrantyUntil",
          label: t.optional(a.warrantyUntil),
          type: "date",
          value: values?.warrantyUntil,
        },
        {
          name: "lastMaintainedOn",
          label: t.optional(a.lastMaintained),
          hint: a.lastMaintainedHint,
          type: "date",
          value: values?.lastMaintainedOn,
          wide: true,
        },
        {
          name: "notes",
          label: t.optional(a.notes),
          type: "textarea",
          value: values?.notes,
          wide: true,
        },
      ]}
    />
  );
}
