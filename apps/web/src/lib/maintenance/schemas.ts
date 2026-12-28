import { z } from "zod";
import { keysOf, optional, optionalText, text } from "@/lib/form-schemas";
import { staffTexts, type StaffTexts } from "@/lib/i18n/staff";
import {
  categorySchema,
  location,
  prioritySchema,
} from "@/lib/work-orders/schemas";

export const frequencySchema = keysOf(staffTexts("en").maintenance.frequencies);

// A work order must not be created before the previous one was due.
const mostDaysAhead: Record<z.infer<typeof frequencySchema>, number> = {
  daily: 0,
  weekly: 6,
  monthly: 27,
  quarterly: 60,
  half_yearly: 60,
  yearly: 60,
};

// Equipment is chosen in the same list as the places, as "asset:" and its ID.
export const assetTarget = (id: string) => `asset:${id}`;

const target = (t: StaffTexts) =>
  z.string().transform((value, context) => {
    const asset = value.startsWith("asset:") ? value.slice(6) : null;
    if (asset !== null && z.uuid().safeParse(asset).success) {
      return { asset_id: asset, building_id: null, space_id: null };
    }
    const place = location(t).safeParse(asset === null ? value : "?");
    if (place.success) return { asset_id: null, ...place.data };
    context.addIssue({ code: "custom", message: t.workOrders.errors.place });
    return z.NEVER;
  });

export const planSchema = (t: StaffTexts) => {
  const { errors } = t.maintenance;
  return z
    .object({
      title: text(t, 3, 160, errors.what),
      target: target(t),
      category: categorySchema,
      priority: prioritySchema,
      every: frequencySchema,
      firstDueOn: z.iso.date(errors.date),
      daysAhead: z
        .string()
        .trim()
        .regex(/^\d{1,2}$/, errors.daysAhead)
        .transform(Number),
      department: optional(z.uuid(errors.gone)),
      person: optional(z.uuid(errors.gone)),
      contractor: optional(z.uuid(errors.gone)),
      instructions: optionalText(t, 5000),
    })
    .refine(({ every, daysAhead }) => daysAhead <= mostDaysAhead[every], {
      path: ["daysAhead"],
      message: errors.daysAhead,
    });
};
