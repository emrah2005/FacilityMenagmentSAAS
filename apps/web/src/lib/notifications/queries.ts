import "server-only";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth/session";
import { statusSchema } from "@/lib/work-orders/schemas";
import { topics } from "./schemas";

export const PAGE_SIZE = 20;

const notificationSchema = z.object({
  id: z.string(),
  kind: z.enum([
    "assigned",
    "unassigned",
    "reassigned",
    "due_date",
    "priority",
    "message",
    "cancelled",
    "updated",
  ]),
  work_order_id: z.string(),
  number: z.number(),
  title: z.string(),
  status: statusSchema,
  actor_name: z.string().nullable(),
  can_open: z.boolean(),
  created_at: z.string(),
  is_unread: z.boolean(),
});

export async function listNotifications(page: number) {
  const { supabase, organization } = await requireWorkspace();
  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await supabase
    .from("my_notifications")
    .select(Object.keys(notificationSchema.shape).join(", "), {
      count: "exact",
    })
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  // PGRST103: the page is past the end of the list.
  if (error && error.code !== "PGRST103") throw error;
  return {
    notifications: notificationSchema.array().parse(data ?? []),
    total: count ?? 0,
  };
}

export async function countUnread() {
  const { supabase, organization } = await requireWorkspace();
  const { count, error } = await supabase
    .from("my_notifications")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("is_unread", true);
  if (error) throw error;
  return count ?? 0;
}

export async function findPreferences() {
  const { supabase, organization } = await requireWorkspace();
  const [stored, enabled] = await Promise.all([
    supabase
      .from("notification_preferences")
      .select("topic, in_app, email, push")
      .eq("organization_id", organization.id),
    supabase.rpc("enabled_notification_channels"),
  ]);
  if (stored.error) throw stored.error;
  if (enabled.error) throw enabled.error;
  const rows = z
    .array(
      z.object({
        topic: z.enum(topics),
        in_app: z.boolean(),
        email: z.boolean(),
        push: z.boolean(),
      }),
    )
    .parse(stored.data);
  // What applies before somebody chooses. The database uses the same values.
  const standard = { in_app: true, email: false, push: true };
  const chosen = (channel: keyof typeof standard) =>
    topics.filter(
      (topic) =>
        rows.find((row) => row.topic === topic)?.[channel] ?? standard[channel],
    );
  return {
    channels: z.array(z.string()).parse(enabled.data),
    inApp: chosen("in_app"),
    email: chosen("email"),
    push: chosen("push"),
  };
}
