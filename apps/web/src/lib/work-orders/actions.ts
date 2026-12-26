"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts } from "@/lib/i18n/server";
import type { StaffTexts } from "@/lib/i18n/staff";
import {
  assignSchema,
  commentSchema,
  noteSchema,
  statusSchema,
  workOrderSchema,
} from "./schemas";

// IDs arrive from the browser and may be forged. The database checks every change.
const isId = (id: string) => z.uuid().safeParse(id).success;

function explain(
  t: StaffTexts,
  error: { code: string },
  messages: Record<string, string>,
): ActionResult {
  if (Object.hasOwn(messages, error.code)) {
    return { error: messages[error.code] };
  }
  if (error.code === "42501" || error.code === "P0002")
    return { error: t.workOrders.errors.refused };
  console.error("Saving a work order failed", error.code);
  return { error: t.errors.failed };
}

const columns = (values: z.output<ReturnType<typeof workOrderSchema>>) => ({
  title: values.title,
  category: values.category,
  priority: values.priority,
  due_on: values.dueOn,
  description: values.description,
  ...values.location,
});

export async function createWorkOrder(
  propertyId: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = workOrderSchema(t).safeParse(input);
  if (!values.success || !isId(propertyId)) return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("work_orders")
    .insert({
      organization_id: organization.id,
      property_id: propertyId,
      ...columns(values.data),
    })
    .select("id")
    .single();
  if (error)
    return explain(t, error, { "23503": t.workOrders.errors.placeGone });
  redirect(`/work-orders/${data.id}?saved=added`);
}

export async function updateWorkOrder(
  id: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = workOrderSchema(t).safeParse(input);
  if (!values.success || !isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("work_orders")
    .update(columns(values.data))
    .eq("id", id)
    .select("id");
  if (error)
    return explain(t, error, { "23503": t.workOrders.errors.placeGone });
  if (!data.length) return { error: t.workOrders.errors.refused };
  redirect(`/work-orders/${id}?saved=changed`);
}

export async function changeStatus(
  id: string,
  newStatus: string,
  note: string,
): Promise<ActionResult> {
  const t = await getTexts();
  const status = statusSchema.safeParse(newStatus);
  const text = noteSchema.safeParse(note);
  if (!isId(id) || !status.success || !text.success)
    return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("change_work_order_status", {
    work_order: id,
    new_status: status.data,
    note: text.data || null,
  });
  if (error) {
    return explain(t, error, {
      "55000": t.workOrders.errors.stepGone,
      "23514": t.errors.noteFirst,
    });
  }
  redirect(`/work-orders/${id}?saved=status`);
}

export async function assignWorkOrder(
  id: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = assignSchema(t).safeParse(input);
  if (!values.success || !isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("assign_work_order", {
    work_order: id,
    member: values.data.member,
  });
  if (error) {
    return explain(t, error, {
      "55000": t.workOrders.errors.finished,
      "23503": t.workOrders.errors.personGone,
    });
  }
  redirect(`/work-orders/${id}?saved=assigned`);
}

export async function addComment(
  id: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = commentSchema(t).safeParse(input);
  if (!values.success || !isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("add_work_order_comment", {
    work_order: id,
    body: values.data.body,
    is_public: values.data.visibility === "public",
  });
  if (error) return explain(t, error, {});
  redirect(`/work-orders/${id}?saved=sent`);
}
