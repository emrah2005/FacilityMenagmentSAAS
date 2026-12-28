"use server";

import type { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireWorkspace } from "@/lib/auth/session";
import { goTo } from "@/lib/go-to";
import { getTexts } from "@/lib/i18n/server";
import type { StaffTexts } from "@/lib/i18n/staff";
import { explainNoMatch, isVersion } from "@/lib/record-version";
import { isId } from "@/lib/records";
import { explain } from "@/lib/save-error";
import { planSchema } from "./schemas";

const columns = (values: z.output<ReturnType<typeof planSchema>>) => ({
  title: values.title,
  category: values.category,
  priority: values.priority,
  every: values.every,
  first_due_on: values.firstDueOn,
  days_ahead: values.daysAhead,
  department_id: values.department,
  assignee_id: values.person,
  contractor_id: values.contractor,
  instructions: values.instructions,
  ...values.target,
});

const messages = (t: StaffTexts) => ({
  "22008": t.maintenance.errors.past,
  "23503": t.maintenance.errors.gone,
  "42501": t.maintenance.errors.refused,
});

export async function createPlan(
  propertyId: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = planSchema(t).safeParse(input);
  if (!values.success || !isId(propertyId)) return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("maintenance_plans")
    .insert({
      organization_id: organization.id,
      property_id: propertyId,
      ...columns(values.data),
    })
    .select("id")
    .single();
  if (error) return explain(t, error, messages(t));
  goTo(`/maintenance/${data.id}?saved=added`);
}

export async function updatePlan(
  id: string,
  version: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = planSchema(t).safeParse(input);
  if (!values.success || !isId(id) || !isVersion(version)) {
    return { error: t.errors.check };
  }
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("maintenance_plans")
    .update(columns(values.data))
    .eq("id", id)
    .eq("updated_at", version)
    .select("id");
  if (error) return explain(t, error, messages(t));
  if (!data.length) {
    const { refused } = t.maintenance.errors;
    return explainNoMatch(
      supabase,
      "maintenance_plans",
      id,
      version,
      t,
      refused,
    );
  }
  goTo(`/maintenance/${id}?saved=changed`);
}

export async function setPlanActive(
  id: string,
  active: boolean,
): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id) || typeof active !== "boolean") {
    return { error: t.errors.check };
  }
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("maintenance_plans")
    .update({ is_active: active })
    .eq("id", id)
    .select("id");
  if (error) return explain(t, error, messages(t));
  if (!data.length) return { error: t.maintenance.errors.refused };
  goTo(`/maintenance/${id}?saved=changed`);
}
