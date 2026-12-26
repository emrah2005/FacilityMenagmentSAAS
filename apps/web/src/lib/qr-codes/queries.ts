import "server-only";
import { headers } from "next/headers";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth/session";

const rowSchema = z.object({
  id: z.string(),
  token: z.string(),
  is_active: z.boolean(),
  building_name: z.string().nullable(),
  space_kind: z.enum(["floor", "unit", "common_area"]).nullable(),
  space_label: z.string().nullable(),
  space_level: z.number().nullable(),
  reports: z.number(),
  last_report_at: z.string().nullable(),
});

export type QrCode = z.infer<typeof rowSchema>;

export const LIST_SIZE = 500;

export async function listQrCodes(propertyId: string) {
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("qr_code_overview")
    .select(Object.keys(rowSchema.shape).join(", "))
    .eq("organization_id", organization.id)
    .eq("property_id", propertyId)
    .order("created_at", { ascending: false })
    .limit(LIST_SIZE);
  if (error) throw error;
  return rowSchema.array().parse(data);
}

export async function isReportingEnabled() {
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("organizations")
    .select("public_reporting_enabled")
    .eq("id", organization.id)
    .single();
  if (error) throw error;
  return z.object({ public_reporting_enabled: z.boolean() }).parse(data)
    .public_reporting_enabled;
}

// The address that goes into printed codes.
export async function siteOrigin() {
  if (process.env.SITE_URL) return new URL(process.env.SITE_URL).origin;
  const list = await headers();
  const host = list.get("host") ?? "localhost:3000";
  return `${list.get("x-forwarded-proto") ?? "http"}://${host}`;
}
