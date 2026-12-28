"use server";

import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { readLanguage, residentTexts } from "@/lib/i18n/resident";
import { readPhoto, savePhoto } from "@/lib/photos/storage";
import { createClient, createVisitorClient } from "@/lib/supabase/server";
import { replySchema, requestKeySchema, requestSchema } from "./schemas";

// Anyone can call these. The database checks the keys and limits how often they work.

export async function submitRequest(
  token: string,
  lang: string,
  key: string,
  input: unknown,
): Promise<ActionResult> {
  const language = readLanguage(lang);
  const t = residentTexts(language);
  const values = requestSchema(t).safeParse(input);
  if (
    !values.success ||
    !requestKeySchema.safeParse(token).success ||
    !requestKeySchema.safeParse(key).success
  ) {
    return { error: t.errors.check };
  }
  const supabase = await createClient();
  if (!supabase) return { error: t.errors.failed };
  const { error } = await supabase.rpc("submit_request", {
    qr_token: token,
    request_key: key,
    description: values.data.description,
    category: values.data.category,
    reporter_name: values.data.name || null,
    reporter_email: values.data.email,
    reporter_phone: values.data.phone,
  });
  if (error?.code === "54000") return { error: t.errors.limit };
  if (error?.code === "P0002") return { error: t.errors.inactive };
  if (error) {
    console.error("Saving a report failed", error.code);
    return { error: t.errors.failed };
  }
  redirect(`/track/${key}?lang=${language}&saved=sent`);
}

export async function replyToRequest(
  key: string,
  lang: string,
  input: unknown,
): Promise<ActionResult> {
  const language = readLanguage(lang);
  const t = residentTexts(language);
  const values = replySchema(t).safeParse(input);
  if (!values.success || !requestKeySchema.safeParse(key).success) {
    return { error: t.errors.check };
  }
  const supabase = await createClient();
  if (!supabase) return { error: t.errors.failed };
  const { error } = await supabase.rpc("reply_to_request", {
    request_key: key,
    body: values.data.body,
  });
  if (error?.code === "54000") return { error: t.errors.limit };
  if (error?.code === "55000") return { error: t.errors.finished };
  if (error) {
    console.error("Saving a reply failed", error.code);
    return { error: t.errors.failed };
  }
  redirect(`/track/${key}?lang=${language}&saved=answered`);
}

export async function addRequestPhoto(
  key: string,
  lang: string,
  form: FormData,
): Promise<ActionResult> {
  const t = residentTexts(readLanguage(lang));
  if (!requestKeySchema.safeParse(key).success) {
    return { error: t.errors.check };
  }
  const photo = await readPhoto(form);
  if (!photo) return { error: t.photos.refused };
  const supabase = await createVisitorClient();
  if (!supabase) return { error: t.errors.failed };
  const { data: id, error } = await supabase.rpc("add_request_photo", {
    request_key: key,
  });
  if (error?.code === "54000") return { error: t.photos.limit };
  if (error?.code === "55000") return { error: t.errors.finished };
  const failure = error ?? (await savePhoto(supabase, id, photo)).error;
  if (failure) {
    console.error("Saving a photo of a report failed", failure.name);
    return { error: t.errors.failed };
  }
  return {};
}
