import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth/session";
import { categorySchema, prioritySchema, statusSchema } from "./schemas";

export const PAGE_SIZE = 20;

const rowSchema = z.object({
  id: z.string(),
  number: z.number(),
  title: z.string(),
  category: categorySchema,
  priority: prioritySchema,
  status: statusSchema,
  due_on: z.string().nullable(),
  is_overdue: z.boolean(),
  property_id: z.string(),
  // Empty when the person may see work orders but not properties.
  property_name: z.string().nullable(),
  building_id: z.string().nullable(),
  building_name: z.string().nullable(),
  space_id: z.string().nullable(),
  space_kind: z.enum(["floor", "unit", "common_area"]).nullable(),
  space_label: z.string().nullable(),
  space_level: z.number().nullable(),
  assignee_id: z.string().nullable(),
  assignee_name: z.string().nullable(),
  department_id: z.string().nullable(),
  department_name: z.string().nullable(),
  contractor_id: z.string().nullable(),
  contractor_name: z.string().nullable(),
  asset_id: z.string().nullable(),
  asset_name: z.string().nullable(),
  maintenance_plan_id: z.string().nullable(),
  created_at: z.string(),
  description: z.string().nullable(),
});

export type WorkOrder = z.infer<typeof rowSchema>;

const columnsOf = (schema: z.ZodObject) => Object.keys(schema.shape).join(", ");

const sorts = {
  newest: { column: "number", ascending: false },
  priority: { column: "priority_rank", ascending: false },
  due: { column: "due_on", ascending: true },
} as const;

// Reads the address of the list page. Unknown values fall back to the default.
export const listFilterSchema = z.object({
  search: z.string().trim().max(100).catch(""),
  status: z.enum(["open", "overdue", "all"]).or(statusSchema).catch("open"),
  priority: prioritySchema.or(z.literal("")).catch(""),
  assignee: z.enum(["", "me", "nobody"]).catch(""),
  property: z.uuid().or(z.literal("")).catch(""),
  department: z.uuid().or(z.literal("")).catch(""),
  sort: z.enum(["newest", "priority", "due"]).catch("newest"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export type ListFilter = z.infer<typeof listFilterSchema>;

export async function listWorkOrders(filter: ListFilter, size = PAGE_SIZE) {
  const { supabase, organization } = await requireWorkspace();
  const { column, ascending } = sorts[filter.sort];

  let query = supabase
    .from("work_order_overview")
    .select(columnsOf(rowSchema), { count: "exact" })
    .eq("organization_id", organization.id);
  if (filter.status === "open") query = query.eq("is_open", true);
  else if (filter.status === "overdue") query = query.eq("is_overdue", true);
  else if (filter.status !== "all") query = query.eq("status", filter.status);
  if (filter.priority) query = query.eq("priority", filter.priority);
  if (filter.property) query = query.eq("property_id", filter.property);
  if (filter.department) query = query.eq("department_id", filter.department);
  if (filter.assignee === "me") query = query.eq("is_mine", true);
  if (filter.assignee === "nobody") query = query.is("assignee_id", null);
  for (const word of filter.search.split(/\s+/).filter(Boolean)) {
    query = query.ilike("search_text", `%${word.replace(/[\\%_]/g, "\\$&")}%`);
  }

  const from = (filter.page - 1) * size;
  query = query.order(column, { ascending });
  if (column !== "number") query = query.order("number", { ascending: false });
  const { data, count, error } = await query.range(from, from + size - 1);
  // PGRST103: the page is past the end of the list.
  if (error && error.code !== "PGRST103") throw error;
  return {
    workOrders: rowSchema.array().parse(data ?? []),
    total: count ?? 0,
  };
}

// The work this person leads or helps with. Open work comes with the nearest due date first.
export async function listMyTasks(isOpen: boolean, page: number) {
  const { supabase, organization } = await requireWorkspace();
  const from = (page - 1) * PAGE_SIZE;
  let query = supabase
    .from("work_order_overview")
    .select(columnsOf(rowSchema), { count: "exact" })
    .eq("organization_id", organization.id)
    .eq("is_mine", true)
    .eq("is_open", isOpen);
  if (isOpen) {
    query = query
      .order("due_on", { ascending: true, nullsFirst: false })
      .order("priority_rank", { ascending: false });
  }
  const { data, count, error } = await query
    .order("number", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  // PGRST103: the page is past the end of the list.
  if (error && error.code !== "PGRST103") throw error;
  return { tasks: rowSchema.array().parse(data ?? []), total: count ?? 0 };
}

// The work orders of a contractor, a piece of equipment or a maintenance plan, newest first.
export async function listWorkOf(
  owner: "contractor_id" | "asset_id" | "maintenance_plan_id",
  id: string,
  onlyOpen = false,
) {
  const { supabase, organization } = await requireWorkspace();
  let query = supabase
    .from("work_order_overview")
    .select(columnsOf(rowSchema), { count: "exact" })
    .eq("organization_id", organization.id)
    .eq(owner, id);
  if (onlyOpen) query = query.eq("is_open", true);
  const { data, count, error } = await query
    .order("number", { ascending: false })
    .limit(50);
  if (error) throw error;
  return { rows: rowSchema.array().parse(data), total: count ?? 0 };
}

export async function countOpenWorkOrders() {
  const { supabase, organization } = await requireWorkspace();
  const count = async (column?: string, value?: string | boolean) => {
    let query = supabase
      .from("work_order_overview")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id)
      .eq("is_open", true);
    if (column) query = query.eq(column, value);
    const { count, error } = await query;
    if (error) throw error;
    return count ?? 0;
  };
  const [open, overdue, mine, byPriority] = await Promise.all([
    count(),
    count("is_overdue", true),
    count("is_mine", true),
    Promise.all(
      prioritySchema.options.map(async (priority) => ({
        priority,
        count: await count("priority", priority),
      })),
    ),
  ]);
  return { open, overdue, mine, byPriority };
}

// Someone who may not see a record gets the same answer as for one that does not exist.
export async function findWorkOrder(id: string) {
  const { supabase, organization } = await requireWorkspace();
  if (!z.uuid().safeParse(id).success) notFound();
  const { data, error } = await supabase
    .from("work_order_overview")
    .select(columnsOf(rowSchema))
    .eq("organization_id", organization.id)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  return rowSchema.parse(data);
}

// When the work order was last changed. Read it before the work order itself: a change
// in between is then noticed when the form is saved.
export async function findVersion(id: string) {
  const { supabase, organization } = await requireWorkspace();
  if (!z.uuid().safeParse(id).success) notFound();
  const { data, error } = await supabase
    .from("work_orders")
    .select("updated_at")
    .eq("organization_id", organization.id)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  return z.string().parse(data.updated_at);
}

const eventSchema = z.object({
  id: z.number(),
  type: z.enum([
    "created",
    "changed",
    "assigned",
    "team_added",
    "team_removed",
    "contractor",
    "status",
  ]),
  from_status: statusSchema.nullable(),
  to_status: statusSchema.nullable(),
  // Empty when only the department was chosen.
  assignee_id: z.string().nullable(),
  department_name: z.string().nullable(),
  assignee_name: z.string().nullable(),
  // Empty when the contractor was taken off.
  contractor_name: z.string().nullable(),
  changed_fields: z.array(z.string()).nullable(),
  note: z.string().nullable(),
  actor_id: z.string().nullable(),
  actor_name: z.string().nullable(),
  created_at: z.string(),
});

export type WorkOrderEvent = z.infer<typeof eventSchema>;

export const HISTORY_SIZE = 200;

// The newest events first.
export async function listEvents(id: string) {
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("work_order_events")
    .select(columnsOf(eventSchema))
    .eq("organization_id", organization.id)
    .eq("work_order_id", id)
    .order("id", { ascending: false })
    .limit(HISTORY_SIZE);
  if (error) throw error;
  return eventSchema.array().parse(data);
}

// The steps this person may take now.
export async function listSteps(id: string) {
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase.rpc("work_order_steps", {
    work_order: id,
  });
  if (error) throw error;
  return z
    .array(z.object({ status: statusSchema, needs_note: z.boolean() }))
    .parse(data);
}

const personSchema = z.object({
  employee_id: z.string(),
  // Empty for somebody who has no login yet and cannot be chosen.
  member_id: z.string().nullable(),
  name: z.string(),
  job_title: z.string().nullable(),
  skills: z.array(z.string()),
  department_ids: z.array(z.string()),
  availability: z.enum(["available", "unavailable"]).nullable(),
  is_away: z.boolean(),
  assigned: z.number(),
  active: z.number(),
  overdue: z.number(),
});

export type Person = z.infer<typeof personSchema>;

// Who may take the work order, with their workload. Only managers receive any rows.
export async function listPeople(id: string) {
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase.rpc("work_order_people", {
    work_order: id,
  });
  if (error) throw error;
  return personSchema.array().parse(data);
}

const teammateSchema = z.object({
  // Empty after the person's login was deleted.
  member_id: z.string().nullable(),
  name: z.string().nullable(),
});

export type Teammate = z.infer<typeof teammateSchema>;

// The people who help the lead now.
export async function listTeam(id: string) {
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("work_order_team")
    .select(columnsOf(teammateSchema))
    .eq("organization_id", organization.id)
    .eq("work_order_id", id)
    .eq("is_lead", false)
    .is("ended_at", null)
    .order("assigned_at")
    .order("id");
  if (error) throw error;
  return teammateSchema.array().parse(data);
}

// Work that was given to somebody else. The person can no longer open it.
export async function listEarlierWork() {
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase.rpc("my_earlier_work");
  if (error) throw error;
  return z
    .array(
      z.object({
        work_order_id: z.string(),
        number: z.number(),
        title: z.string(),
        property_name: z.string(),
        assigned_at: z.string(),
        ended_at: z.string(),
      }),
    )
    .parse(data);
}

const commentSchema = z.object({
  id: z.number(),
  body: z.string(),
  is_public: z.boolean(),
  from_reporter: z.boolean(),
  author_name: z.string().nullable(),
  created_at: z.string(),
});

export type Comment = z.infer<typeof commentSchema>;

// The newest messages first.
export async function listComments(id: string) {
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("work_order_comments")
    .select(columnsOf(commentSchema))
    .eq("organization_id", organization.id)
    .eq("work_order_id", id)
    .order("id", { ascending: false })
    .limit(HISTORY_SIZE);
  if (error) throw error;
  return commentSchema.array().parse(data);
}

const requestSchema = z.object({
  id: z.string(),
  description: z.string(),
  reporter_name: z.string().nullable(),
  reporter_email: z.string().nullable(),
  reporter_phone: z.string().nullable(),
  created_at: z.string(),
});

// What residents sent about this work order. Only managers receive any rows.
export async function listRequests(id: string) {
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("maintenance_requests")
    .select(columnsOf(requestSchema))
    .eq("organization_id", organization.id)
    .eq("work_order_id", id)
    .order("created_at");
  if (error) throw error;
  return requestSchema.array().parse(data);
}

const photoSchema = z.object({
  id: z.string(),
  request_id: z.string().nullable(),
  is_public: z.boolean(),
  uploaded_by: z.string().nullable(),
  uploader_name: z.string().nullable(),
  created_at: z.string(),
});

export type Photo = z.infer<typeof photoSchema>;

export async function listPhotos(id: string) {
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("work_order_photos")
    .select(columnsOf(photoSchema))
    .eq("organization_id", organization.id)
    .eq("work_order_id", id)
    .order("created_at");
  if (error) throw error;
  return photoSchema.array().parse(data);
}
