import "server-only";
import { z } from "zod";
import { findRow, listAll, listPage } from "@/lib/records";
import { contractStateSchema, specialtySchema } from "./schemas";

const contractorSchema = z.object({
  id: z.string(),
  updated_at: z.string(),
  name: z.string(),
  contact_name: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  address: z.string().nullable(),
  specialties: z.array(specialtySchema),
  contract_starts_on: z.string().nullable(),
  contract_ends_on: z.string().nullable(),
  contract_state: contractStateSchema,
  notes: z.string().nullable(),
  is_active: z.boolean(),
  open_work: z.number(),
  done_work: z.number(),
});

// Reads the address of the list page. Unknown values fall back to the default.
export const listFilterSchema = z.object({
  search: z.string().trim().max(100).catch(""),
  specialty: specialtySchema.or(z.literal("")).catch(""),
  contract: z.enum(["", "expiring", "expired"]).catch(""),
  status: z.enum(["active", "inactive"]).catch("active"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export const listContractors = (filter: z.infer<typeof listFilterSchema>) =>
  listPage("contractor_overview", contractorSchema, filter, (query) => {
    let narrowed = query.eq("is_active", filter.status === "active");
    if (filter.specialty)
      narrowed = narrowed.contains("specialties", [filter.specialty]);
    if (filter.contract)
      narrowed = narrowed.eq("contract_state", filter.contract);
    return narrowed.order("name");
  });

export const findContractor = (id: string) =>
  findRow("contractor_overview", contractorSchema, id);

// Those who can be chosen, and the one that is chosen already.
export async function listContractorChoices(chosen?: string | null) {
  const schema = z.object({
    id: z.string(),
    name: z.string(),
    is_active: z.boolean(),
  });
  const contractors = await listAll("contractors", schema, (query) =>
    query.order("name"),
  );
  return contractors
    .filter(({ id, is_active }) => is_active || id === chosen)
    .map(({ id, name }): [string, string] => [id, name]);
}

// Everybody who has or had the work order. Only they can have a cost for it.
export async function listContractorsOfWork(workOrderId: string) {
  const [periods, names] = await Promise.all([
    listAll(
      "work_order_contractors",
      z.object({ contractor_id: z.string() }),
      (query) => query.eq("work_order_id", workOrderId),
    ),
    listAll("contractors", z.object({ id: z.string(), name: z.string() })),
  ]);
  const ids = new Set(periods.map((period) => period.contractor_id));
  return names
    .filter(({ id }) => ids.has(id))
    .map(({ id, name }): [string, string] => [id, name]);
}

const activitySchema = z.object({
  id: z.string(),
  type: z.enum([
    "given",
    "ended",
    "done",
    "cost",
    "cost_cancelled",
    "document",
  ]),
  at: z.string(),
  work_order_id: z.string().nullable(),
  number: z.number().nullable(),
  title: z.string(),
  amount: z.number().nullable(),
});

export const listActivity = (contractorId: string) =>
  listPage("contractor_activity", activitySchema, { size: 50 }, (query) =>
    query.eq("contractor_id", contractorId).order("at", { ascending: false }),
  );

const expenseSchema = z.object({
  id: z.string(),
  property_name: z.string().nullable(),
  work_order_id: z.string().nullable(),
  work_order_number: z.number().nullable(),
  contractor_name: z.string().nullable(),
  description: z.string(),
  amount: z.number(),
  spent_on: z.string(),
  invoice_number: z.string().nullable(),
  cancelled_at: z.string().nullable(),
  cancel_reason: z.string().nullable(),
});

export type Expense = z.infer<typeof expenseSchema>;

export const listExpenses = (
  owner: "contractor_id" | "work_order_id",
  id: string,
) =>
  listAll("expense_overview", expenseSchema, (query) =>
    query.eq(owner, id).order("spent_on", { ascending: false }),
  );
