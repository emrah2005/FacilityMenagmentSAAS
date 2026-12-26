import { z } from "zod";
import { keysOf, optional, optionalText, text } from "@/lib/form-schemas";
import { staffTexts, type StaffTexts } from "@/lib/i18n/staff";

const keys = staffTexts("en");

const wholeNumber = (t: StaffTexts, min: number, max: number) => {
  const message = t.errors.wholeNumber(min, max);
  return z
    .string()
    .trim()
    .regex(/^-?\d{1,4}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);
};

const floorCount = (t: StaffTexts) => wholeNumber(t, 0, 100);

export const editPropertySchema = (t: StaffTexts) =>
  z.object({
    name: text(t, 2, 120, t.properties.errors.name),
    type: keysOf(keys.properties.types),
    address: text(t, 2, 200, t.properties.errors.address),
    city: text(t, 2, 80, t.properties.errors.city),
    postalCode: optionalText(t, 12),
    country: keysOf(keys.properties.countries),
    description: optionalText(t, 2000),
  });

export const createPropertySchema = (t: StaffTexts) =>
  editPropertySchema(t).extend({
    oneBuilding: z.enum(["yes", "no"]),
    floors: floorCount(t),
  });

export const editBuildingSchema = (t: StaffTexts) =>
  z.object({
    name: text(t, 1, 120, t.buildings.errors.name),
    address: optionalText(t, 200),
    constructionYear: optional(wholeNumber(t, 1000, 2200)),
    description: optionalText(t, 2000),
  });

export const createBuildingSchema = (t: StaffTexts) =>
  editBuildingSchema(t).extend({
    floors: floorCount(t),
  });

export const floorSchema = (t: StaffTexts) =>
  z.object({ level: wholeNumber(t, -20, 200) });

// A comma is the usual decimal sign in Macedonian.
const area = (t: StaffTexts) =>
  optional(
    z
      .string()
      .trim()
      .regex(/^\d{1,6}([.,]\d{1,2})?$/, t.units.errors.area)
      .transform((value) => Number(value.replace(",", ".")))
      .refine((value) => value > 0, t.units.errors.areaZero),
  );

export const editUnitSchema = (t: StaffTexts) =>
  z.object({
    label: text(t, 1, 60, t.units.errors.number),
    floorId: optional(z.uuid()),
    unitType: keysOf(keys.units.types),
    floorArea: area(t),
    notes: optionalText(t, 2000),
  });

export const MAX_UNITS_AT_ONCE = 200;

export const addUnitsSchema = (t: StaffTexts) =>
  z
    .object({
      first: text(t, 1, 60, t.units.errors.number),
      last: z.string().trim(),
      floorId: optional(z.uuid()),
      unitType: keysOf(keys.units.types),
    })
    .superRefine(({ first, last }, context) => {
      if (!last) return;
      const issue = (message: string) =>
        context.addIssue({ code: "custom", path: ["last"], message });
      if (!/^\d{1,5}$/.test(first) || !/^\d{1,5}$/.test(last)) {
        issue(t.units.errors.plainNumbers);
      } else if (Number(last) < Number(first)) {
        issue(t.units.errors.order);
      } else if (Number(last) - Number(first) >= MAX_UNITS_AT_ONCE) {
        issue(t.units.errors.tooMany(MAX_UNITS_AT_ONCE));
      }
    });

export function unitLabels({ first, last }: { first: string; last: string }) {
  if (!last) return [first];
  const start = Number(first);
  return Array.from({ length: Number(last) - start + 1 }, (_, index) =>
    String(start + index),
  );
}
