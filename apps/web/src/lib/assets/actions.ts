"use server";

import type { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireWorkspace } from "@/lib/auth/session";
import { goTo } from "@/lib/go-to";
import { getTexts } from "@/lib/i18n/server";
import { explainNoMatch, isVersion } from "@/lib/record-version";
import { isId } from "@/lib/records";
import { explain } from "@/lib/save-error";
import { assetSchema } from "./schemas";

const columns = (values: z.output<ReturnType<typeof assetSchema>>) => ({
  name: values.name,
  category: values.category,
  contractor_id: values.contractor,
  manufacturer: values.manufacturer,
  model: values.model,
  serial_number: values.serialNumber,
  installed_on: values.installedOn,
  warranty_until: values.warrantyUntil,
  last_maintained_on: values.lastMaintainedOn,
  notes: values.notes,
  ...values.location,
});

export async function createAsset(
  propertyId: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = assetSchema(t).safeParse(input);
  if (!values.success || !isId(propertyId)) return { error: t.errors.check };
  const { supabase, organization } = await requireWorkspace();
  const { data, error } = await supabase
    .from("assets")
    .insert({
      organization_id: organization.id,
      property_id: propertyId,
      ...columns(values.data),
    })
    .select("id")
    .single();
  if (error) {
    const { gone, refused } = t.assets.errors;
    return explain(t, error, { "23503": gone, "42501": refused });
  }
  goTo(`/assets/${data.id}?saved=added`);
}

export async function updateAsset(
  id: string,
  version: string,
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = assetSchema(t).safeParse(input);
  if (!values.success || !isId(id) || !isVersion(version)) {
    return { error: t.errors.check };
  }
  const { gone, refused } = t.assets.errors;
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("assets")
    .update(columns(values.data))
    .eq("id", id)
    .eq("updated_at", version)
    .select("id");
  if (error) return explain(t, error, { "23503": gone, "42501": refused });
  if (!data.length) {
    return explainNoMatch(supabase, "assets", id, version, t, refused);
  }
  goTo(`/assets/${id}?saved=changed`);
}

export async function setAssetActive(
  id: string,
  active: boolean,
): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id) || typeof active !== "boolean") {
    return { error: t.errors.check };
  }
  const { refused } = t.assets.errors;
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase
    .from("assets")
    .update({ is_active: active })
    .eq("id", id)
    .select("id");
  if (error) return explain(t, error, { "42501": refused });
  if (!data.length) return { error: refused };
  goTo(`/assets/${id}?saved=changed`);
}
