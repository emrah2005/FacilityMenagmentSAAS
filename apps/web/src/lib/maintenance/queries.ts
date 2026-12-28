import "server-only";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth/session";
import { today } from "@/lib/employees/queries";
import { findRow, listAll, listPage } from "@/lib/records";
import { categorySchema, prioritySchema } from "@/lib/work-orders/schemas";
import { frequencySchema } from "./schemas";

const rowSchema = z.object({
  id: z.string(),
  updated_at: z.string(),
  property_id: z.string(),
  property_name: z.string().nullable(),
  asset_id: z.string().nullable(),
  asset_name: z.string().nullable(),
  asset_is_active: z.boolean(),
  building_id: z.string().nullable(),
  building_name: z.string().nullable(),
  space_id: z.string().nullable(),
  space_kind: z.enum(["floor", "unit", "common_area"]).nullable(),
  space_label: z.string().nullable(),
  space_level: z.number().nullable(),
  title: z.string(),
  instructions: z.string().nullable(),
  category: categorySchema,
  priority: prioritySchema,
  every: frequencySchema,
  first_due_on: z.string(),
  next_due_on: z.string(),
  days_ahead: z.number(),
  department_id: z.string().nullable(),
  department_name: z.string().nullable(),
  assignee_id: z.string().nullable(),
  assignee_name: z.string().nullable(),
  contractor_id: z.string().nullable(),
  contractor_name: z.string().nullable(),
  is_approved: z.boolean(),
  is_active: z.boolean(),
  open_work_order_id: z.string().nullable(),
  open_number: z.number().nullable(),
  open_due_on: z.string().nullable(),
  is_overdue: z.boolean(),
  // Of the open work order, or else of the next one.
  due_on: z.string(),
});

export type Plan = z.infer<typeof rowSchema>;

// Reads the address of the list page. Unknown values fall back to the default.
export const listFilterSchema = z.object({
  search: z.string().trim().max(100).catch(""),
  property: z.uuid().or(z.literal("")).catch(""),
  status: z.enum(["active", "soon", "overdue", "paused"]).catch("active"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export const addDays = (day: string, days: number) =>
  new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);

// The nearest date first.
export const listPlans = (filter: z.infer<typeof listFilterSchema>) =>
  listPage("maintenance_plan_overview", rowSchema, filter, (query) => {
    let narrowed = query;
    if (filter.status === "overdue") {
      // Late work stays late when its plan is paused.
      narrowed = narrowed.eq("is_overdue", true);
    } else {
      narrowed = narrowed.eq("is_active", filter.status !== "paused");
    }
    if (filter.status === "soon") {
      narrowed = narrowed
        .eq("asset_is_active", true)
        .lte("due_on", addDays(today(), 30));
    }
    if (filter.property) narrowed = narrowed.eq("property_id", filter.property);
    return narrowed.order("due_on");
  });

export const listPlansOf = (assetId: string) =>
  listAll("maintenance_plan_overview", rowSchema, (query) =>
    query.eq("asset_id", assetId).order("due_on"),
  );

export const findPlan = (id: string) =>
  findRow("maintenance_plan_overview", rowSchema, id);

// Who may work in this property, for the people who manage its plans.
export async function listWorkers(propertyId: string) {
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase.rpc("property_workers", {
    property: propertyId,
  });
  if (error) throw error;
  return z
    .array(z.object({ member_id: z.string(), name: z.string() }))
    .parse(data);
}
