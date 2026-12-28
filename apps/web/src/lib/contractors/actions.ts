"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireWorkspace } from "@/lib/auth/session";
import { goTo } from "@/lib/go-to";
import { getTexts } from "@/lib/i18n/server";
import { explainNoMatch, isVersion } from "@/lib/record-version";
import { isId } from "@/lib/records";
import { explain } from "@/lib/save-error";
import {
  contractorChoiceSchema,
  contractorSchema,
  expenseSchema,
} from "./schemas";

const columns = (values: z.output<ReturnType<typeof contractorSchema>>) => ({
  name: values.name,
  contact_name: values.contactName,
  phone: values.phone,
  email: values.email,
  address: values.address,
  specialties: values.specialties,
  contract_starts_on: values.startsOn,
  contract_ends_on: values.endsOn,
  notes: values.notes,
});

export async function createContractor(input: unknown): Promise<ActionResult> {
  const t = await getTexts();
  const values = contractorSchema(t).safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("contractors")
    .insert({ organization_id: organization.id, ...columns(values.data) })
    .select("id")
    .single();
  if (error) {
    const { duplicate, refused } = t.contractors.errors;
    return explain(t, error, { "23505": duplicate, "42501": refused });
  }
  goTo(`/contractors/${data.id}?saved=added`);
}

export async function updateContractor(
  id: string,
  version: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = contractorSchema(t).safeParse(input);
  if (!values.success || !isId(id) || !isVersion(version)) {
    return { error: t.errors.check };
  }
  const { duplicate, refused } = t.contractors.errors;
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("contractors")
    .update(columns(values.data))
    .eq("id", id)
    .eq("updated_at", version)
    .select("id");
  if (error) {
    return explain(t, error, { "23505": duplicate, "42501": refused });
  }
  if (!data.length) {
    return explainNoMatch(supabase, "contractors", id, version, t, refused);
  }
  goTo(`/contractors/${id}?saved=changed`);
}

export async function setContractorActive(
  id: string,
  active: boolean,
): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id) || typeof active !== "boolean") {
    return { error: t.errors.check };
  }
  const { refused } = t.contractors.errors;
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("contractors")
    .update({ is_active: active })
    .eq("id", id)
    .select("id");
  if (error) return explain(t, error, { "42501": refused });
  if (!data.length) return { error: refused };
  goTo(`/contractors/${id}?saved=changed`);
}

export async function assignContractor(
  workOrderId: string,
  version: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = contractorChoiceSchema(t).safeParse(input);
  if (!values.success || !isId(workOrderId) || !isVersion(version)) {
    return { error: t.errors.check };
  }
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("set_work_order_contractor", {
    work_order: workOrderId,
    seen_version: version,
    contractor: values.data.contractor,
    reason: values.data.reason,
  });
  if (error) {
    const { errors } = t.workOrders;
    return explain(t, error, {
      P0002: errors.refused,
      "42501": errors.refused,
      "55000": errors.finished,
      "55006": t.contractors.errors.nobodyElse,
      "23503": t.contractors.errors.gone,
      "23514": errors.reason,
      PT409: errors.assignedElsewhere,
    });
  }
  const saved = values.data.contractor ? "contractor" : "noContractor";
  goTo(`/work-orders/${workOrderId}?saved=${saved}`);
}

// Costs of a work order name one of its contractors. Other costs of a contractor name the
// property. The database checks that they belong together.
export async function addExpense(
  owner: { workOrder: string; property: string } | { contractor: string },
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = expenseSchema(t).safeParse(input);
  if (!values.success || !Object.values(owner).every(isId)) {
    return { error: t.errors.check };
  }
  const { supabase, organization } = await requireWorkspace();
  const { error } = await supabase.from("expenses").insert({
    organization_id: organization.id,
    ...("contractor" in owner
      ? { contractor_id: owner.contractor, property_id: values.data.who }
      : {
          contractor_id: values.data.who,
          property_id: owner.property,
          work_order_id: owner.workOrder,
        }),
    description: values.data.description,
    amount: values.data.amount,
    spent_on: values.data.spentOn,
    invoice_number: values.data.invoice,
  });
  if (error) {
    const { errors } = t.expenses;
    return explain(t, error, {
      "42501": errors.refused,
      "23503": errors.contractor,
      "23514": errors.date,
    });
  }
  refresh();
  return { success: t.expenses.saved };
}

export async function cancelExpense(
  id: string,
  reason: string,
): Promise<ActionResult> {
  const t = await getTexts();
  const text = z.string().trim().max(500, t.errors.tooLong(500));
  const checked = text.safeParse(reason);
  if (!isId(id)) return { error: t.errors.check };
  if (!checked.success) return { error: checked.error.issues[0].message };
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("cancel_expense", {
    expense: id,
    reason: checked.data,
  });
  if (error) {
    return explain(t, error, {
      P0002: t.expenses.errors.refused,
      "42501": t.expenses.errors.refused,
      "23514": t.errors.noteFirst,
    });
  }
  refresh();
  return {};
}
