"use server";

import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireWorkspace } from "@/lib/auth/session";
import { goTo } from "@/lib/go-to";
import { getTexts } from "@/lib/i18n/server";
import type { StaffTexts } from "@/lib/i18n/staff";
import { deletePhoto, readPhoto, savePhoto } from "@/lib/photos/storage";
import { explainNoMatch, isVersion } from "@/lib/record-version";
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
  asset_id: values.asset,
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
  goTo(`/work-orders/${data.id}?saved=added`);
}

export async function updateWorkOrder(
  id: string,
  version: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = workOrderSchema(t).safeParse(input);
  if (!values.success || !isId(id) || !isVersion(version)) {
    return { error: t.errors.check };
  }
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("work_orders")
    .update(columns(values.data))
    .eq("id", id)
    .eq("updated_at", version)
    .select("id");
  if (error)
    return explain(t, error, { "23503": t.workOrders.errors.placeGone });
  if (!data.length) {
    const { refused } = t.workOrders.errors;
    return explainNoMatch(supabase, "work_orders", id, version, t, refused);
  }
  goTo(`/work-orders/${id}?saved=changed`);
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
  goTo(`/work-orders/${id}?saved=status`);
}

export async function assignWorkOrder(
  id: string,
  version: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = assignSchema(t).safeParse(input);
  if (!values.success || !isId(id) || !isVersion(version)) {
    return { error: t.errors.check };
  }
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("assign_work", {
    work_order: id,
    seen_version: version,
    department: values.data.department,
    member: values.data.member,
    team: values.data.team,
    reason: values.data.reason,
  });
  if (error) {
    return explain(t, error, {
      "55000": t.workOrders.errors.finished,
      "23503": t.workOrders.errors.personGone,
      "23514": t.workOrders.errors.reason,
      PT409: t.workOrders.errors.assignedElsewhere,
    });
  }
  const saved = values.data.member ? "assigned" : "department";
  goTo(`/work-orders/${id}?saved=${saved}`);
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
  goTo(`/work-orders/${id}?saved=sent`);
}

export async function addPhoto(
  id: string,
  visibility: string,
  form: FormData,
): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const photo = await readPhoto(form);
  if (!photo) return { error: t.workOrders.photos.refused };
  const { data, error } = await supabase.rpc("add_work_order_photo", {
    work_order: id,
    is_public: visibility === "public",
  });
  if (error) return explain(t, error, { "54000": t.workOrders.photos.limit });
  const { error: failure } = await savePhoto(supabase, data, photo);
  if (failure) {
    console.error("Saving a photo failed", failure.name);
    return { error: t.errors.failed };
  }
  return {};
}

export async function removePhoto(
  id: string,
  photo: string,
): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id) || !isId(photo)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("remove_work_order_photo", { photo });
  if (error) return explain(t, error, {});
  // From here on nobody sees the photo. If deleting its file fails, trying again works.
  const { data: files, error: failure } = await deletePhoto(supabase, photo);
  // The storage reports no error when its rules refuse to delete a file.
  if (failure || files.length === 0) {
    console.error("Deleting a photo failed", failure?.name);
    return { error: t.errors.failed };
  }
  goTo(`/work-orders/${id}?saved=photo`);
}
