"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts } from "@/lib/i18n/server";
import { preferencesSchema } from "./schemas";

// The database marks only notifications of the signed-in person, whatever ID arrives.
export async function openNotification(id: string, workOrderId: string) {
  const isValid = [id, workOrderId].every(
    (value) => z.uuid().safeParse(value).success,
  );
  if (!isValid) redirect("/notifications");
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("mark_notifications_read", {
    ids: [id],
  });
  // The task matters more than the mark, so it opens anyway.
  if (error) console.error("Marking as read failed", error.code);
  redirect(`/work-orders/${workOrderId}`);
}

export async function markAllRead() {
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("mark_notifications_read");
  if (error) throw error;
  redirect("/notifications?saved=read");
}

export async function savePreferences(input: unknown): Promise<ActionResult> {
  const t = await getTexts();
  const values = preferencesSchema.safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { error } = await supabase.rpc("save_notification_preferences", {
    organization: organization.id,
    in_app: values.data.inApp,
    email: values.data.email ?? null,
    push: values.data.push ?? null,
  });
  if (error) {
    console.error("Saving notification settings failed", error.code);
    return { error: t.errors.failed };
  }
  return { success: t.notifications.saved, keepValues: true };
}
