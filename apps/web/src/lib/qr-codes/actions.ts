"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts } from "@/lib/i18n/server";
import type { StaffTexts } from "@/lib/i18n/staff";
import { qrCodeSchema } from "./schemas";

// IDs arrive from the browser and may be forged. The database checks every change.
const areIds = (...ids: string[]) =>
  ids.every((id) => z.uuid().safeParse(id).success);

function explain(t: StaffTexts, error: { code: string }): ActionResult {
  if (error.code === "42501" || error.code === "P0002")
    return { error: t.qrCodes.errors.refused };
  if (error.code === "23503") {
    return { error: t.qrCodes.errors.placeGone };
  }
  console.error("Saving a QR code failed", error.code);
  return { error: t.errors.failed };
}

const listPath = (propertyId: string, saved: string) =>
  `/properties/${propertyId}/qr-codes?saved=${saved}`;

export async function createQrCode(
  propertyId: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = qrCodeSchema(t).safeParse(input);
  if (!values.success || !areIds(propertyId)) return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { error } = await supabase.from("qr_codes").insert({
    organization_id: organization.id,
    property_id: propertyId,
    ...values.data.location,
  });
  if (error) return explain(t, error);
  redirect(listPath(propertyId, "added"));
}

export async function setQrCodeActive(
  propertyId: string,
  id: string,
  active: boolean,
): Promise<ActionResult> {
  const t = await getTexts();
  if (!areIds(propertyId, id) || typeof active !== "boolean") {
    return { error: t.errors.check };
  }
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("qr_codes")
    .update({ is_active: active })
    .eq("id", id)
    .select("id");
  if (error) return explain(t, error);
  if (!data.length) return { error: t.qrCodes.errors.refused };
  redirect(listPath(propertyId, "code"));
}

export async function renewQrCode(
  propertyId: string,
  id: string,
): Promise<ActionResult> {
  const t = await getTexts();
  if (!areIds(propertyId, id)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { error } = await supabase.rpc("renew_qr_code", { qr_code: id });
  if (error) return explain(t, error);
  redirect(listPath(propertyId, "code"));
}

export async function setReporting(
  propertyId: string,
  enabled: boolean,
): Promise<ActionResult> {
  const t = await getTexts();
  if (!areIds(propertyId) || typeof enabled !== "boolean")
    return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("organizations")
    .update({ public_reporting_enabled: enabled })
    .eq("id", organization.id)
    .select("id");
  if (error) return explain(t, error);
  if (!data.length) return { error: t.qrCodes.errors.refused };
  redirect(listPath(propertyId, "reporting"));
}
