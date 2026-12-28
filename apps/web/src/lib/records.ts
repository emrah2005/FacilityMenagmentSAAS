import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth/session";

export const PAGE_SIZE = 20;

export const isId = (id: string) => z.uuid().safeParse(id).success;

type Table =
  | "assets"
  | "asset_overview"
  | "contractors"
  | "contractor_activity"
  | "contractor_overview"
  | "documents"
  | "expense_overview"
  | "maintenance_plan_overview"
  | "work_order_contractors";

type Supabase = Awaited<ReturnType<typeof requireWorkspace>>["supabase"];

const select = (
  supabase: Supabase,
  table: Table,
  schema: z.ZodObject,
  organization: string,
) =>
  supabase
    .from(table)
    .select(Object.keys(schema.shape).join(", "), { count: "exact" })
    .eq("organization_id", organization);

type Query = ReturnType<typeof select>;

// Someone who may not see a record gets the same answer as for one that does not exist.
export async function findRow<Schema extends z.ZodObject>(
  table: Table,
  schema: Schema,
  id: string,
) {
  const { supabase, organization } = await requireWorkspace();
  if (!isId(id)) notFound();
  const { data, error } = await select(supabase, table, schema, organization.id)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  return schema.parse(data);
}

// One page of a list. Every word of the search must appear in the record.
export async function listPage<Schema extends z.ZodObject>(
  table: Table,
  schema: Schema,
  { search = "", page = 1, size = PAGE_SIZE },
  narrow: (query: Query) => Query,
) {
  const { supabase, organization } = await requireWorkspace();
  let query = select(supabase, table, schema, organization.id);
  for (const word of search.split(/\s+/).filter(Boolean)) {
    query = query.ilike("search_text", `%${word.replace(/[\\%_]/g, "\\$&")}%`);
  }
  const from = (page - 1) * size;
  const { data, count, error } = await narrow(query)
    .order("id")
    .range(from, from + size - 1);
  // PGRST103: the page is past the end of the list.
  if (error && error.code !== "PGRST103") throw error;
  return {
    rows: schema.array().parse(data ?? []) as z.infer<Schema>[],
    total: count ?? 0,
    pages: Math.ceil((count ?? 0) / size),
  };
}

// All rows. The API returns at most 1000 per request.
export async function listAll<Schema extends z.ZodObject>(
  table: Table,
  schema: Schema,
  narrow: (query: Query) => Query = (query) => query,
) {
  const rows: z.infer<Schema>[] = [];
  for (let page = 1; ; page++) {
    const part = await listPage(table, schema, { page, size: 1000 }, narrow);
    rows.push(...part.rows);
    if (part.rows.length < 1000) return rows;
  }
}
