"use client";

import { ActionForm } from "@/components/ui/action-form";
import {
  addFloor,
  addUnits,
  createBuilding,
  createProperty,
  updateBuilding,
  updateProperty,
  updateUnit,
} from "@/lib/properties/actions";
import { useTexts } from "@/lib/i18n/client";
import type { StaffTexts } from "@/lib/i18n/staff";
import {
  addUnitsSchema,
  createBuildingSchema,
  createPropertySchema,
  editBuildingSchema,
  editPropertySchema,
  editUnitSchema,
  floorSchema,
} from "@/lib/properties/schemas";

type PropertyValues = Record<
  | "name"
  | "type"
  | "address"
  | "city"
  | "postalCode"
  | "country"
  | "description",
  string
>;

const propertyFields = (t: StaffTexts, values?: PropertyValues) => [
  {
    name: "name" as const,
    label: t.properties.name,
    value: values?.name,
    wide: true,
  },
  {
    name: "address" as const,
    label: t.properties.address,
    value: values?.address,
  },
  { name: "city" as const, label: t.properties.city, value: values?.city },
  {
    name: "postalCode" as const,
    label: t.optional(t.properties.postalCode),
    value: values?.postalCode,
  },
  {
    name: "country" as const,
    label: t.properties.country,
    type: "select" as const,
    options: t.properties.countries,
    value: values?.country ?? "MK",
  },
  {
    name: "type" as const,
    label: t.properties.type,
    type: "select" as const,
    options: t.properties.types,
    value: values?.type ?? "residential",
  },
  {
    name: "description" as const,
    label: t.optional(t.properties.details),
    type: "textarea" as const,
    value: values?.description,
    wide: true,
  },
];

const floorsField = (t: StaffTexts) => ({
  name: "floors" as const,
  label: t.buildings.floors,
  type: "number" as const,
  value: "0",
  hint: t.buildings.floorsHint,
});

export function CreatePropertyForm() {
  const t = useTexts();
  return (
    <ActionForm
      columns
      schema={createPropertySchema(t)}
      action={createProperty}
      submitLabel={t.properties.add}
      fields={[
        ...propertyFields(t),
        {
          name: "oneBuilding",
          label: t.buildings.title,
          type: "select",
          options: t.properties.oneBuilding,
          value: "yes",
        },
        { ...floorsField(t), hint: t.properties.floorsHint },
      ]}
    />
  );
}

export function EditPropertyForm({
  id,
  version,
  values,
}: {
  id: string;
  version: string;
  values: PropertyValues;
}) {
  const t = useTexts();
  return (
    <ActionForm
      columns
      schema={editPropertySchema(t)}
      action={updateProperty.bind(null, id, version)}
      submitLabel={t.saveChanges}
      fields={propertyFields(t, values)}
    />
  );
}

type BuildingValues = Record<
  "name" | "address" | "constructionYear" | "description",
  string
>;

const buildingFields = (t: StaffTexts, values?: BuildingValues) => [
  {
    name: "name" as const,
    label: t.buildings.name,
    value: values?.name,
  },
  {
    name: "address" as const,
    label: t.optional(t.buildings.address),
    value: values?.address,
  },
  {
    name: "constructionYear" as const,
    label: t.optional(t.buildings.year),
    type: "number" as const,
    value: values?.constructionYear,
  },
];

const buildingDescription = (t: StaffTexts, value?: string) => ({
  name: "description" as const,
  label: t.optional(t.buildings.information),
  type: "textarea" as const,
  value,
  wide: true,
});

export function CreateBuildingForm({ propertyId }: { propertyId: string }) {
  const t = useTexts();
  return (
    <ActionForm
      columns
      schema={createBuildingSchema(t)}
      action={createBuilding.bind(null, propertyId)}
      submitLabel={t.buildings.add}
      fields={[...buildingFields(t), floorsField(t), buildingDescription(t)]}
    />
  );
}

export function EditBuildingForm({
  id,
  version,
  values,
}: {
  id: string;
  version: string;
  values: BuildingValues;
}) {
  const t = useTexts();
  return (
    <ActionForm
      columns
      schema={editBuildingSchema(t)}
      action={updateBuilding.bind(null, id, version)}
      submitLabel={t.saveChanges}
      fields={[
        ...buildingFields(t, values),
        buildingDescription(t, values.description),
      ]}
    />
  );
}

export function AddFloorForm({ buildingId }: { buildingId: string }) {
  const t = useTexts();
  return (
    <ActionForm
      schema={floorSchema(t)}
      action={addFloor.bind(null, buildingId)}
      submitLabel={t.floors.add}
      fields={[
        {
          name: "level",
          label: t.floors.number,
          type: "number",
          hint: t.floors.numberHint,
        },
      ]}
    />
  );
}

type FloorOptions = [id: string, name: string][];

export function AddUnitsForm({
  buildingId,
  floors,
}: {
  buildingId: string;
  floors: FloorOptions;
}) {
  const t = useTexts();
  return (
    <ActionForm
      schema={addUnitsSchema(t)}
      action={addUnits.bind(null, buildingId)}
      submitLabel={t.units.add}
      fields={[
        { name: "first", label: t.units.number },
        {
          name: "last",
          label: t.optional(t.units.upTo),
          hint: t.units.upToHint,
        },
        {
          name: "floorId",
          label: t.floors.one,
          type: "select",
          options: [["", t.notSet], ...floors],
        },
        {
          name: "unitType",
          label: t.units.type,
          type: "select",
          options: t.units.types,
          value: "apartment",
        },
      ]}
    />
  );
}

export function EditUnitForm({
  id,
  version,
  floors,
  values,
}: {
  id: string;
  version: string;
  floors: FloorOptions;
  values: Record<
    "label" | "floorId" | "unitType" | "floorArea" | "notes",
    string
  >;
}) {
  const t = useTexts();
  return (
    <ActionForm
      columns
      schema={editUnitSchema(t)}
      action={updateUnit.bind(null, id, version)}
      submitLabel={t.units.save}
      fields={[
        { name: "label", label: t.units.number, value: values.label },
        {
          name: "floorId",
          label: t.floors.one,
          type: "select",
          options: [["", t.notSet], ...floors],
          value: values.floorId,
        },
        {
          name: "unitType",
          label: t.units.type,
          type: "select",
          options: t.units.types,
          value: values.unitType,
        },
        {
          name: "floorArea",
          label: t.optional(t.units.areaField),
          value: values.floorArea,
        },
        {
          name: "notes",
          label: t.optional(t.units.notes),
          type: "textarea",
          value: values.notes,
          wide: true,
        },
      ]}
    />
  );
}
