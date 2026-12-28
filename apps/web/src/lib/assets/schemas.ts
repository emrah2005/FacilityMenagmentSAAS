import { z } from "zod";
import { keysOf, optional, optionalText, text } from "@/lib/form-schemas";
import { staffTexts, type StaffTexts } from "@/lib/i18n/staff";
import { location, type Category } from "@/lib/work-orders/schemas";

export const assetCategorySchema = keysOf(staffTexts("en").assets.categories);
export type AssetCategory = z.infer<typeof assetCategorySchema>;

// The suggestion for a work order or plan. The person can choose another one.
export const workCategories: Record<AssetCategory, Category> = {
  elevator: "elevator",
  boiler: "heating",
  heating: "heating",
  water_pump: "plumbing",
  generator: "electrical",
  fire_safety: "security",
  electrical: "electrical",
  security: "security",
  other: "other",
};

export const assetSchema = (t: StaffTexts) => {
  const day = () => optional(z.iso.date(t.assets.errors.date));
  return z.object({
    name: text(t, 2, 160, t.assets.errors.name),
    category: assetCategorySchema,
    location: location(t),
    contractor: optional(z.uuid(t.assets.errors.gone)),
    manufacturer: optionalText(t, 120),
    model: optionalText(t, 120),
    serialNumber: optionalText(t, 120),
    installedOn: day(),
    warrantyUntil: day(),
    lastMaintainedOn: day(),
    notes: optionalText(t, 2000),
  });
};
