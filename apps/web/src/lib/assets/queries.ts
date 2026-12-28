import "server-only";
import { z } from "zod";
import { findRow, listAll, listPage } from "@/lib/records";
import { assetCategorySchema } from "./schemas";

const rowSchema = z.object({
  id: z.string(),
  updated_at: z.string(),
  property_id: z.string(),
  // Empty when the person may see equipment but not properties.
  property_name: z.string().nullable(),
  building_id: z.string().nullable(),
  building_name: z.string().nullable(),
  space_id: z.string().nullable(),
  space_kind: z.enum(["floor", "unit", "common_area"]).nullable(),
  space_label: z.string().nullable(),
  space_level: z.number().nullable(),
  name: z.string(),
  category: assetCategorySchema,
  manufacturer: z.string().nullable(),
  model: z.string().nullable(),
  serial_number: z.string().nullable(),
  installed_on: z.string().nullable(),
  warranty_until: z.string().nullable(),
  warranty_state: z.enum(["none", "active", "expired"]),
  contractor_id: z.string().nullable(),
  contractor_name: z.string().nullable(),
  last_maintained_on: z.string().nullable(),
  last_done_on: z.string().nullable(),
  next_due_on: z.string().nullable(),
  is_overdue: z.boolean(),
  notes: z.string().nullable(),
  is_active: z.boolean(),
});

// Reads the address of the list page. Unknown values fall back to the default.
export const listFilterSchema = z.object({
  search: z.string().trim().max(100).catch(""),
  category: assetCategorySchema.or(z.literal("")).catch(""),
  property: z.uuid().or(z.literal("")).catch(""),
  status: z.enum(["active", "overdue", "inactive"]).catch("active"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export const listAssets = (filter: z.infer<typeof listFilterSchema>) =>
  listPage("asset_overview", rowSchema, filter, (query) => {
    let narrowed = query.eq("is_active", filter.status !== "inactive");
    if (filter.status === "overdue") narrowed = narrowed.eq("is_overdue", true);
    if (filter.category) narrowed = narrowed.eq("category", filter.category);
    if (filter.property) narrowed = narrowed.eq("property_id", filter.property);
    return narrowed.order("name");
  });

export const findAsset = (id: string) =>
  findRow("asset_overview", rowSchema, id);

// The equipment of a property that can be chosen, and the one that is chosen already.
export async function listAssetChoices(
  propertyId: string,
  chosen?: string | null,
) {
  const schema = rowSchema.pick({
    id: true,
    name: true,
    category: true,
    building_id: true,
    space_id: true,
    is_active: true,
  });
  const assets = await listAll("assets", schema, (query) =>
    query.eq("property_id", propertyId).order("name"),
  );
  return assets.filter(({ id, is_active }) => is_active || id === chosen);
}
