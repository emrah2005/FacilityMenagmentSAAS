"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireWorkspace } from "@/lib/auth/session";
import { goTo } from "@/lib/go-to";
import { getTexts } from "@/lib/i18n/server";
import type { StaffTexts } from "@/lib/i18n/staff";
import { explainNoMatch, isVersion } from "@/lib/record-version";
import {
  addUnitsSchema,
  createBuildingSchema,
  createPropertySchema,
  editBuildingSchema,
  editPropertySchema,
  editUnitSchema,
  floorSchema,
  unitLabels,
} from "./schemas";

// The record ID arrives from the browser and may be forged. The database accepts a
// change only when the signed-in person has the right to that record.
const isId = (id: string) => z.uuid().safeParse(id).success;

function explain(
  t: StaffTexts,
  error: { code: string },
  messages: { duplicate?: string; inUse?: string } = {},
): ActionResult {
  if (error.code === "23505" && messages.duplicate) {
    return { error: messages.duplicate };
  }
  if (error.code === "23503" && messages.inUse) {
    return { error: messages.inUse };
  }
  if (error.code === "42501" || error.code === "P0002")
    return { error: t.properties.errors.refused };
  console.error("Saving failed", error.code);
  return { error: t.errors.failed };
}

const propertyColumns = (
  values: z.output<ReturnType<typeof editPropertySchema>>,
) => ({
  name: values.name,
  type: values.type,
  address: values.address,
  city: values.city,
  postal_code: values.postalCode,
  country: values.country,
  description: values.description,
});

export async function createProperty(input: unknown): Promise<ActionResult> {
  const t = await getTexts();
  const values = createPropertySchema(t).safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase.rpc("create_property", {
    org: organization.id,
    property_name: values.data.name,
    property_type: values.data.type,
    street_address: values.data.address,
    city_name: values.data.city,
    country_code: values.data.country,
    post_code: values.data.postalCode,
    details: values.data.description,
    one_building: values.data.oneBuilding === "yes",
    floor_count: values.data.floors,
  });
  if (error) return explain(t, error);
  goTo(`/properties/${data}?saved=added`);
}

export async function updateProperty(
  id: string,
  version: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = editPropertySchema(t).safeParse(input);
  if (!values.success || !isId(id) || !isVersion(version)) {
    return { error: t.errors.check };
  }
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("properties")
    .update(propertyColumns(values.data))
    .eq("id", id)
    .eq("updated_at", version)
    .select("id");
  if (error) return explain(t, error);
  if (!data.length) {
    const { refused } = t.properties.errors;
    return explainNoMatch(supabase, "properties", id, version, t, refused);
  }
  goTo(`/properties/${id}?saved=changed`);
}

export async function setPropertyStatus(
  id: string,
  status: "active" | "archived",
): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id) || !["active", "archived"].includes(status)) {
    return { error: t.errors.check };
  }
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("properties")
    .update({ status })
    .eq("id", id)
    .select("id");
  if (error) return explain(t, error);
  if (!data.length) return { error: t.properties.errors.refused };
  goTo(
    `/properties/${id}?saved=${status === "archived" ? "archived" : "restored"}`,
  );
}

export async function deleteProperty(id: string): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("properties")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    return explain(t, error, {
      inUse: t.properties.errors.inUse,
    });
  }
  if (!data.length) return { error: t.properties.errors.refused };
  goTo("/properties?saved=deleted");
}

export async function createBuilding(
  propertyId: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = createBuildingSchema(t).safeParse(input);
  if (!values.success || !isId(propertyId)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase.rpc("create_building", {
    property: propertyId,
    building_name: values.data.name,
    building_address: values.data.address,
    year_built: values.data.constructionYear,
    details: values.data.description,
    floor_count: values.data.floors,
  });
  if (error)
    return explain(t, error, {
      duplicate: t.buildings.errors.duplicate,
    });
  goTo(`/buildings/${data}?saved=added`);
}

export async function updateBuilding(
  id: string,
  version: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = editBuildingSchema(t).safeParse(input);
  if (!values.success || !isId(id) || !isVersion(version)) {
    return { error: t.errors.check };
  }
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("buildings")
    .update({
      name: values.data.name,
      address: values.data.address,
      construction_year: values.data.constructionYear,
      description: values.data.description,
    })
    .eq("id", id)
    .eq("updated_at", version)
    .select("id");
  if (error)
    return explain(t, error, {
      duplicate: t.buildings.errors.duplicate,
    });
  if (!data.length) {
    const { refused } = t.properties.errors;
    return explainNoMatch(supabase, "buildings", id, version, t, refused);
  }
  goTo(`/buildings/${id}?saved=changed`);
}

export async function deleteBuilding(id: string): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const building = await supabase
    .from("buildings")
    .select("property_id")
    .eq("id", id)
    .maybeSingle();
  if (building.error) return explain(t, building.error);
  if (!building.data) return { error: t.properties.errors.refused };
  const { data, error } = await supabase.rpc("delete_building", {
    building: id,
  });
  if (error) {
    return explain(t, error, {
      inUse: t.buildings.errors.inUse,
    });
  }
  if (!data) return { error: t.properties.errors.refused };
  goTo(`/properties/${building.data.property_id}?saved=deleted`);
}

// Reads the company and property from the building, never from the browser.
async function findParent(buildingId: string) {
  const { supabase } = await requireWorkspace();
  if (!isId(buildingId)) return { supabase, parent: null };
  const { data } = await supabase
    .from("buildings")
    .select("organization_id, property_id, building_id:id")
    .eq("id", buildingId)
    .maybeSingle();
  return { supabase, parent: data };
}

export async function addFloor(
  buildingId: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = floorSchema(t).safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const { supabase, parent } = await findParent(buildingId);
  if (!parent) return { error: t.properties.errors.refused };
  const { error } = await supabase
    .from("spaces")
    .insert({ ...parent, kind: "floor", level: values.data.level });
  if (error) {
    return explain(t, error, {
      duplicate: t.floors.errors.duplicate,
    });
  }
  refresh();
  return { success: t.floors.added };
}

export async function addUnits(
  buildingId: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = addUnitsSchema(t).safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const { supabase, parent } = await findParent(buildingId);
  if (!parent) return { error: t.properties.errors.refused };
  const labels = unitLabels(values.data);
  // One statement: either every unit is added or none.
  const { error } = await supabase.from("spaces").insert(
    labels.map((label) => ({
      ...parent,
      kind: "unit",
      label,
      parent_id: values.data.floorId,
      unit_type: values.data.unitType,
    })),
  );
  if (error) {
    return explain(t, error, {
      duplicate: t.units.errors.duplicateMany,
      inUse: t.floors.errors.gone,
    });
  }
  refresh();
  return {
    success: t.units.added(labels.length),
  };
}

export async function updateUnit(
  id: string,
  version: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = editUnitSchema(t).safeParse(input);
  if (!values.success || !isId(id) || !isVersion(version)) {
    return { error: t.errors.check };
  }
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("spaces")
    .update({
      label: values.data.label,
      parent_id: values.data.floorId,
      unit_type: values.data.unitType,
      floor_area: values.data.floorArea,
      notes: values.data.notes,
    })
    .eq("id", id)
    .eq("updated_at", version)
    .eq("kind", "unit")
    .select("id");
  if (error) {
    return explain(t, error, {
      duplicate: t.units.errors.duplicate,
      inUse: t.floors.errors.gone,
    });
  }
  if (!data.length) {
    const { refused } = t.properties.errors;
    return explainNoMatch(supabase, "spaces", id, version, t, refused);
  }
  refresh();
  return { success: t.units.saved, keepValues: true };
}

export async function deleteSpace(id: string): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("spaces")
    .delete()
    .eq("id", id)
    .select("building_id");
  if (error) {
    return explain(t, error, {
      inUse: t.units.errors.inUse,
    });
  }
  if (!data.length) return { error: t.properties.errors.refused };
  goTo(`/buildings/${data[0].building_id}?saved=deleted`);
}
