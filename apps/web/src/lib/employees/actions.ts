"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireWorkspace } from "@/lib/auth/session";
import { goTo } from "@/lib/go-to";
import { getTexts } from "@/lib/i18n/server";
import type { StaffTexts } from "@/lib/i18n/staff";
import { isVersion } from "@/lib/record-version";
import { createVisitorClient } from "@/lib/supabase/server";
import { findEmployee } from "./queries";
import {
  absenceSchema,
  accessSchema,
  departmentSchema,
  employeeSchema,
} from "./schemas";

// The record ID arrives from the browser and may be forged. The database accepts a
// change only when the signed-in person has the right to that record.
const isId = (id: string) => z.uuid().safeParse(id).success;

function explain(
  t: StaffTexts,
  error: { code: string },
  messages: Record<string, string> = {},
): ActionResult {
  const { errors } = t.employees;
  const message = {
    "42501": errors.refused,
    P0002: errors.gone,
    ...messages,
  }[error.code];
  if (message) return { error: message };
  console.error("Saving failed", error.code);
  return { error: t.errors.failed };
}

async function saveEmployee(
  target: { id: string; version: string } | null,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = employeeSchema(t).safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase.rpc("save_employee", {
    organization: organization.id,
    employee: target?.id ?? null,
    seen_version: target?.version ?? null,
    full_name: values.data.name,
    email: values.data.email,
    phone: values.data.phone,
    job_title: values.data.jobTitle,
    skills: values.data.skills,
    availability: values.data.availability,
    departments: values.data.departments,
  });
  if (error) {
    const { errors } = t.employees;
    return explain(t, error, {
      PT409: t.errors.changed,
      "23505": errors.duplicateEmail,
      "23503": errors.departmentGone,
      "23514": t.errors.check,
    });
  }
  goTo(`/employees/${data}?saved=${target ? "changed" : "added"}`);
}

export async function createEmployee(input: unknown) {
  return saveEmployee(null, input);
}

export async function updateEmployee(
  id: string,
  version: string,
  input: unknown,
): Promise<ActionResult> {
  if (!isId(id) || !isVersion(version)) {
    return { error: (await getTexts()).errors.check };
  }
  return saveEmployee({ id, version }, input);
}

export async function setEmployeeActive(
  id: string,
  active: boolean,
): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id) || typeof active !== "boolean") {
    return { error: t.errors.check };
  }
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("set_employee_active", {
    employee: id,
    active,
  });
  if (error) return explain(t, error, { "55000": t.employees.errors.self });
  goTo(`/employees/${id}?saved=${active ? "activated" : "deactivated"}`);
}

export async function changeAccess(
  id: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = accessSchema(t).safeParse(input);
  if (!values.success || !isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("change_employee_access", {
    employee: id,
    role: values.data.role,
    property_scope: values.data.scope,
    properties: values.data.scope === "all" ? [] : values.data.properties,
  });
  if (error) return explain(t, error, { "55000": t.employees.errors.self });
  refresh();
  return { success: t.employees.accessSaved, keepValues: true };
}

// Returns the link once. The database keeps only its fingerprint, so a lost link is
// replaced by a new one.
export async function inviteEmployee(
  id: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = accessSchema(t).safeParse(input);
  if (!values.success || !isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase.rpc("invite_employee", {
    employee: id,
    role: values.data.role,
    property_scope: values.data.scope,
    properties: values.data.scope === "all" ? [] : values.data.properties,
  });
  if (error) {
    return explain(t, error, { "55000": t.employees.errors.cannotInvite });
  }
  refresh();
  const origin = (await headers()).get("origin") ?? "";
  return {
    success: t.employees.invited,
    keepValues: true,
    link: `${origin}/invite/${z.string().parse(data)}`,
  };
}

export async function withdrawInvitation(id: string): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("revoke_invitation", { employee: id });
  if (error) return explain(t, error);
  goTo(`/employees/${id}?saved=withdrawn`);
}

// Sends the same email as "Forgot your password?". The manager never sees a password.
export async function sendPasswordLink(id: string): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id)) return { error: t.errors.check };
  const { can } = await requireWorkspace();
  if (!can("members.manage")) return { error: t.employees.errors.refused };
  const employee = await findEmployee(id);
  if (!employee.member_id || !employee.email) {
    return { error: t.employees.errors.gone };
  }
  // Not the manager's own client, which would tie the link to the manager's browser.
  const visitor = await createVisitorClient();
  if (!visitor) return { error: t.auth.errors.notConnected };
  const origin = (await headers()).get("origin");
  const { error } = await visitor.auth.resetPasswordForEmail(
    employee.email,
    origin ? { redirectTo: `${origin}/auth/confirm` } : undefined,
  );
  if (error) {
    if (error.status === 429) return { error: t.auth.errors.tooMany };
    console.error("Password reset request failed", error.code ?? error.name);
    return { error: t.errors.failed };
  }
  goTo(`/employees/${id}?saved=password`);
}

export async function addAbsence(
  id: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = absenceSchema(t).safeParse(input);
  if (!values.success || !isId(id)) return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { error } = await supabase.from("employee_absences").insert({
    organization_id: organization.id,
    employee_id: id,
    starts_on: values.data.from,
    ends_on: values.data.to,
  });
  if (error) return explain(t, error, { "23503": t.employees.errors.gone });
  refresh();
  return { success: t.employees.absenceAdded };
}

export async function deleteAbsence(id: string): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("employee_absences")
    .delete()
    .eq("id", id)
    .select("employee_id");
  if (error) return explain(t, error);
  if (!data.length) return { error: t.employees.errors.gone };
  goTo(`/employees/${data[0].employee_id}?saved=deleted`);
}

export async function addDepartment(input: unknown): Promise<ActionResult> {
  const t = await getTexts();
  const values = departmentSchema(t).safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { error } = await supabase
    .from("departments")
    .insert({ organization_id: organization.id, name: values.data.name });
  if (error) {
    return explain(t, error, { "23505": t.departments.errors.duplicate });
  }
  refresh();
  return { success: t.departments.added };
}

async function changeDepartment(
  t: StaffTexts,
  id: string,
  values: { name: string } | { is_active: boolean },
): Promise<ActionResult | null> {
  if (!isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("departments")
    .update(values)
    .eq("id", id)
    .select("id");
  if (error) {
    return explain(t, error, { "23505": t.departments.errors.duplicate });
  }
  return data.length ? null : { error: t.employees.errors.refused };
}

export async function renameDepartment(
  id: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = departmentSchema(t).safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const problem = await changeDepartment(t, id, { name: values.data.name });
  if (problem) return problem;
  refresh();
  return { success: t.departments.renamed, keepValues: true };
}

export async function setDepartmentActive(
  id: string,
  active: boolean,
): Promise<ActionResult> {
  const t = await getTexts();
  if (typeof active !== "boolean") return { error: t.errors.check };
  const problem = await changeDepartment(t, id, { is_active: active });
  if (problem) return problem;
  goTo("/departments?saved=changed");
}

export async function setSeveralDepartments(
  allowed: boolean,
): Promise<ActionResult> {
  const t = await getTexts();
  if (typeof allowed !== "boolean") return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("organizations")
    .update({ allow_multiple_departments: allowed })
    .eq("id", organization.id)
    .select("id");
  if (error) return explain(t, error);
  if (!data.length) return { error: t.employees.errors.refused };
  goTo("/departments?saved=reporting");
}
