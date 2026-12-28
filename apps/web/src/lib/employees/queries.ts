import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser, requireWorkspace } from "@/lib/auth/session";

const PAGE_SIZE = 20;

const employeeSchema = z.object({
  id: z.string(),
  updated_at: z.string(),
  member_id: z.string().nullable(),
  full_name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  job_title: z.string().nullable(),
  skills: z.array(z.string()),
  availability: z.enum(["available", "unavailable"]).nullable(),
  is_active: z.boolean(),
});
const departmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  is_active: z.boolean(),
});
const linkSchema = z.object({
  employee_id: z.string(),
  department_id: z.string(),
});
const absenceSchema = z.object({
  id: z.string(),
  employee_id: z.string(),
  starts_on: z.string(),
  ends_on: z.string(),
});

export type Department = z.infer<typeof departmentSchema>;
export type Employee = z.infer<typeof employeeSchema> & {
  departments: Department[];
  isAway: boolean;
};

// Reads the address of the list page. Unknown values fall back to the default.
export const listFilterSchema = z.object({
  search: z.string().trim().max(100).catch(""),
  department: z.uuid().or(z.literal("")).catch(""),
  status: z.enum(["active", "inactive"]).catch("active"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export type ListFilter = z.infer<typeof listFilterSchema>;

const byName = new Intl.Collator("mk", { numeric: true }).compare;

// All customers are in this time zone for now.
export const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Skopje" }).format(
    new Date(),
  );

// All rows of the company that this person may see.
async function readAll<Schema extends z.ZodObject>(
  table:
    | "employees"
    | "departments"
    | "employee_departments"
    | "employee_absences"
    | "roles"
    | "properties",
  schema: Schema,
  order: string[],
) {
  const { supabase, organization } = await requireWorkspace();
  const rows: z.infer<Schema>[] = [];
  // The API returns at most 1000 rows per request.
  for (let from = 0; ; from += 1000) {
    let query = supabase
      .from(table)
      .select(Object.keys(schema.shape).join(", "))
      .eq("organization_id", organization.id);
    for (const column of order) query = query.order(column);
    const { data, error } = await query.range(from, from + 999);
    if (error) throw error;
    rows.push(...schema.array().parse(data));
    if (data.length < 1000) return rows;
  }
}

export async function listDepartments() {
  const [departments, links] = await Promise.all([
    readAll("departments", departmentSchema, ["id"]),
    readAll("employee_departments", linkSchema, [
      "employee_id",
      "department_id",
    ]),
  ]);
  return departments
    .map((department) => ({
      ...department,
      employees: links.filter((link) => link.department_id === department.id)
        .length,
    }))
    .sort((a, b) => byName(a.name, b.name));
}

export async function allowsSeveralDepartments() {
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("organizations")
    .select("allow_multiple_departments")
    .eq("id", organization.id)
    .single();
  if (error) throw error;
  return z.boolean().parse(data.allow_multiple_departments);
}

async function allEmployees() {
  const [employees, departments, links, absences] = await Promise.all([
    readAll("employees", employeeSchema, ["id"]),
    readAll("departments", departmentSchema, ["id"]),
    readAll("employee_departments", linkSchema, [
      "employee_id",
      "department_id",
    ]),
    readAll("employee_absences", absenceSchema, ["id"]),
  ]);
  const day = today();
  const byId = new Map(departments.map((item) => [item.id, item]));
  return employees
    .map((employee): Employee => ({
      ...employee,
      departments: links
        .filter((link) => link.employee_id === employee.id)
        .flatMap((link) => byId.get(link.department_id) ?? [])
        .sort((a, b) => byName(a.name, b.name)),
      isAway: absences.some(
        (absence) =>
          absence.employee_id === employee.id &&
          absence.starts_on <= day &&
          absence.ends_on >= day,
      ),
    }))
    .sort((a, b) => byName(a.full_name, b.full_name));
}

export async function listEmployees(filter: ListFilter) {
  const words = filter.search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (await allEmployees()).filter((employee) => {
    const text = [employee.full_name, employee.job_title, ...employee.skills]
      .join(" ")
      .toLowerCase();
    return (
      employee.is_active === (filter.status === "active") &&
      (!filter.department ||
        employee.departments.some(({ id }) => id === filter.department)) &&
      words.every((word) => text.includes(word))
    );
  });
  const from = (filter.page - 1) * PAGE_SIZE;
  return {
    employees: matches.slice(from, from + PAGE_SIZE),
    total: matches.length,
    pages: Math.max(1, Math.ceil(matches.length / PAGE_SIZE)),
  };
}

// Someone who may not see a record gets the same answer as for one that does not exist.
export async function findEmployee(id: string) {
  const employee = (await allEmployees()).find((item) => item.id === id);
  if (!employee) notFound();
  return employee;
}

// Absences that are over are not shown.
export async function listAbsences(employeeId: string) {
  const day = today();
  return (
    await readAll("employee_absences", absenceSchema, ["starts_on", "id"])
  ).filter(
    (absence) => absence.employee_id === employeeId && absence.ends_on >= day,
  );
}

export async function countOpenWork(memberId: string) {
  const { supabase, organization } = await requireWorkspace();
  const count = async (column: "is_open" | "is_overdue") => {
    const { count, error } = await supabase
      .from("work_order_overview")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id)
      .eq("assignee_id", memberId)
      .eq(column, true);
    if (error) throw error;
    return count ?? 0;
  };
  const [open, overdue] = await Promise.all([
    count("is_open"),
    count("is_overdue"),
  ]);
  return { open, overdue };
}

export async function findAccess(memberId: string) {
  const [{ supabase, organization }, user] = await Promise.all([
    requireWorkspace(),
    requireUser(),
  ]);
  const [member, properties] = await Promise.all([
    supabase
      .from("organization_members")
      .select("user_id, role_id, property_scope")
      .eq("organization_id", organization.id)
      .eq("id", memberId)
      .maybeSingle(),
    supabase
      .from("member_properties")
      .select("property_id")
      .eq("organization_id", organization.id)
      .eq("member_id", memberId),
  ]);
  if (member.error) throw member.error;
  if (properties.error) throw properties.error;
  if (!member.data) notFound();
  const access = z
    .object({
      user_id: z.string(),
      role_id: z.string(),
      property_scope: z.enum(["all", "assigned"]),
    })
    .parse(member.data);
  return {
    isOwn: access.user_id === user.id,
    roleId: access.role_id,
    scope: access.property_scope,
    propertyIds: z
      .array(z.object({ property_id: z.string() }))
      .parse(properties.data)
      .map((row) => row.property_id),
  };
}

// The invitation that still waits for an answer. It may have expired.
export async function findOpenInvitation(employeeId: string) {
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("invitations")
    .select("role_id, property_scope, property_ids, created_at, expires_at")
    .eq("organization_id", organization.id)
    .eq("employee_id", employeeId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .maybeSingle();
  if (error) throw error;
  return z
    .object({
      role_id: z.string(),
      property_scope: z.enum(["all", "assigned"]),
      property_ids: z.array(z.string()),
      created_at: z.string(),
      expires_at: z.string(),
    })
    .transform((invitation) => ({
      ...invitation,
      isExpired: new Date(invitation.expires_at) <= new Date(),
    }))
    .nullable()
    .parse(data);
}

export const listRoles = () =>
  readAll(
    "roles",
    z.object({
      id: z.string(),
      name: z.string(),
      template_key: z.string().nullable(),
    }),
    ["name", "id"],
  );

// Archived ones too, so that saving does not take them away.
export async function listPropertyChoices() {
  const schema = z.object({ id: z.string(), name: z.string() });
  return (await readAll("properties", schema, ["id"])).sort((a, b) =>
    byName(a.name, b.name),
  );
}
