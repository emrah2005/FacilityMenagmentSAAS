import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth/session";

export const PAGE_SIZE = 12;

const propertyType = z.enum([
  "residential",
  "commercial",
  "mixed",
  "industrial",
]);
const propertyStatus = z.enum(["active", "archived"]);

const overviewSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: propertyType,
  address: z.string(),
  city: z.string(),
  status: propertyStatus,
  buildings: z.number(),
  units: z.number(),
});

const sorts = {
  name: { column: "name", ascending: true },
  newest: { column: "created_at", ascending: false },
  units: { column: "units", ascending: false },
} as const;

// Reads the address of the list page. Unknown values fall back to the default.
export const listFilterSchema = z.object({
  search: z.string().trim().max(100).catch(""),
  type: propertyType.or(z.literal("")).catch(""),
  status: propertyStatus.catch("active"),
  sort: z.enum(["name", "newest", "units"]).catch("name"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export type ListFilter = z.infer<typeof listFilterSchema>;

export async function listProperties(filter: ListFilter) {
  const { supabase, organization } = await requireWorkspace();
  const { column, ascending } = sorts[filter.sort];

  let query = supabase
    .from("property_overview")
    .select("id, name, type, address, city, status, buildings, units", {
      count: "exact",
    })
    .eq("organization_id", organization.id)
    .eq("status", filter.status);
  if (filter.type) query = query.eq("type", filter.type);
  for (const word of filter.search.split(/\s+/).filter(Boolean)) {
    query = query.ilike("search_text", `%${word.replace(/[\\%_]/g, "\\$&")}%`);
  }

  const from = (filter.page - 1) * PAGE_SIZE;
  const { data, count, error } = await query
    .order(column, { ascending })
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  // PGRST103: the page is past the end of the list.
  if (error && error.code !== "PGRST103") throw error;
  return {
    properties: overviewSchema.array().parse(data ?? []),
    total: count ?? 0,
  };
}

export async function countRecords() {
  const { supabase, organization } = await requireWorkspace();
  const count = async (
    table: "properties" | "buildings" | "spaces",
    column?: string,
    value?: string,
  ) => {
    let query = supabase
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id);
    if (column) query = query.eq(column, value);
    const { count, error } = await query;
    if (error) throw error;
    return count ?? 0;
  };
  const [properties, buildings, units] = await Promise.all([
    count("properties", "status", "active"),
    count("buildings"),
    count("spaces", "kind", "unit"),
  ]);
  return { properties, buildings, units };
}

const propertySchema = z.object({
  id: z.string(),
  updated_at: z.string(),
  name: z.string(),
  type: propertyType,
  address: z.string(),
  city: z.string(),
  postal_code: z.string().nullable(),
  country: z.string(),
  description: z.string().nullable(),
  status: propertyStatus,
});

const buildingSchema = z.object({
  id: z.string(),
  updated_at: z.string(),
  property_id: z.string(),
  name: z.string(),
  address: z.string().nullable(),
  construction_year: z.number().nullable(),
  description: z.string().nullable(),
});

const spaceSchema = z.object({
  id: z.string(),
  updated_at: z.string(),
  building_id: z.string(),
  kind: z.enum(["floor", "unit", "common_area"]),
  parent_id: z.string().nullable(),
  level: z.number().nullable(),
  label: z.string().nullable(),
  unit_type: z
    .enum(["apartment", "commercial", "garage", "storage", "other"])
    .nullable(),
  floor_area: z.number().nullable(),
  notes: z.string().nullable(),
});

export type Space = z.infer<typeof spaceSchema>;

// Someone who may not see a record gets the same answer as for one that does not exist.
async function findRecord<Schema extends z.ZodObject>(
  table: "properties" | "buildings" | "spaces",
  schema: Schema,
  id: string,
) {
  const { supabase, organization } = await requireWorkspace();
  if (!z.uuid().safeParse(id).success) notFound();
  const { data, error } = await supabase
    .from(table)
    .select(Object.keys(schema.shape).join(", "))
    .eq("organization_id", organization.id)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  return schema.parse(data);
}

async function listRecords<Schema extends z.ZodObject>(
  table: "buildings" | "spaces",
  schema: Schema,
  parent: "property_id" | "building_id",
  id: string,
) {
  const { supabase, organization } = await requireWorkspace();
  const rows: z.infer<Schema>[] = [];
  // The API returns at most 1000 rows per request.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from(table)
      .select(Object.keys(schema.shape).join(", "))
      .eq("organization_id", organization.id)
      .eq(parent, id)
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...schema.array().parse(data));
    if (data.length < 1000) return rows;
  }
}

const byLabel = new Intl.Collator("mk", { numeric: true }).compare;

export const findProperty = (id: string) =>
  findRecord("properties", propertySchema, id);
export const findBuilding = (id: string) =>
  findRecord("buildings", buildingSchema, id);
export const findSpace = (id: string) => findRecord("spaces", spaceSchema, id);

export async function listBuildings(propertyId: string) {
  const [buildings, spaces] = await Promise.all([
    listRecords("buildings", buildingSchema, "property_id", propertyId),
    listRecords("spaces", spaceSchema, "property_id", propertyId),
  ]);
  return buildings
    .map((building) => {
      const inside = spaces.filter(
        (space) => space.building_id === building.id,
      );
      return {
        ...building,
        floors: inside.filter((space) => space.kind === "floor").length,
        units: inside.filter((space) => space.kind === "unit").length,
      };
    })
    .sort((a, b) => byLabel(a.name, b.name));
}

export async function listSpaces(buildingId: string) {
  const spaces = await listRecords(
    "spaces",
    spaceSchema,
    "building_id",
    buildingId,
  );
  return {
    floors: spaces
      .filter((space) => space.kind === "floor")
      .sort((a, b) => (b.level ?? 0) - (a.level ?? 0)),
    units: spaces
      .filter((space) => space.kind === "unit")
      .sort((a, b) => byLabel(a.label ?? "", b.label ?? "")),
  };
}

// Names for a choice list, sorted.
export async function listPropertyNames() {
  const { supabase, organization } = await requireWorkspace();
  const schema = z.object({ id: z.string(), name: z.string() });
  const names: z.infer<typeof schema>[] = [];
  // The API returns at most 1000 rows per request.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("properties")
      .select("id, name")
      .eq("organization_id", organization.id)
      .eq("status", "active")
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    names.push(...schema.array().parse(data));
    if (data.length < 1000) break;
  }
  return names.sort((a, b) => byLabel(a.name, b.name));
}

// Every building of a property with its floors and units.
export async function listPlaces(propertyId: string) {
  const [buildings, spaces] = await Promise.all([
    listRecords("buildings", buildingSchema, "property_id", propertyId),
    listRecords("spaces", spaceSchema, "property_id", propertyId),
  ]);
  return buildings
    .sort((a, b) => byLabel(a.name, b.name))
    .map((building) => ({
      id: building.id,
      name: building.name,
      spaces: spaces
        .filter((space) => space.building_id === building.id)
        .sort(
          (a, b) =>
            a.kind.localeCompare(b.kind) ||
            (a.level ?? 0) - (b.level ?? 0) ||
            byLabel(a.label ?? "", b.label ?? ""),
        ),
    }));
}
