"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireWorkspace } from "@/lib/auth/session";
import { goTo } from "@/lib/go-to";
import { getTexts } from "@/lib/i18n/server";
import type { StaffTexts } from "@/lib/i18n/staff";
import { isId } from "@/lib/records";
import { readDocument } from "./file";
import {
  documentSchema,
  MAX_DOCUMENT_BYTES,
  type DocumentOwner,
} from "./schemas";

const isOwner = (owner: DocumentOwner) =>
  z
    .object({ type: z.enum(["contractor", "asset"]), id: z.uuid() })
    .safeParse(owner).success;

function explain(t: StaffTexts, error: { code: string }): ActionResult {
  const { limit, refused } = t.documents.errors;
  const message = {
    "54000": limit,
    P0002: refused,
    "42501": refused,
    "23514": t.errors.check,
  }[error.code];
  if (message) return { error: message };
  console.error("Changing a document failed", error.code);
  return { error: t.errors.failed };
}

export async function addDocument(
  owner: DocumentOwner,
  form: FormData,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = documentSchema(t).safeParse({
    title: form.get("title"),
    kind: form.get("kind"),
    expiresOn: form.get("expiresOn"),
  });
  if (!values.success || !isOwner(owner)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const sent = form.get("file");
  const file =
    sent instanceof File && sent.size <= MAX_DOCUMENT_BYTES
      ? readDocument(new Uint8Array(await sent.arrayBuffer()))
      : null;
  if (!file) return { error: t.documents.errors.file };
  const { data, error } = await supabase.rpc("add_document", {
    [owner.type]: owner.id,
    kind: values.data.kind,
    title: values.data.title,
    mime_type: file.type,
    expires_on: values.data.expiresOn,
  });
  if (error) return explain(t, error);
  // The storage accepts the file only under the name that the database just gave out.
  // Without its file, the document is not shown to anybody.
  const { error: failure } = await supabase.storage
    .from("documents")
    .upload(z.string().parse(data), file.bytes, { contentType: file.type });
  if (failure) {
    console.error("Saving a document failed", failure.name);
    return { error: t.errors.failed };
  }
  refresh();
  return { success: t.documents.saved };
}

export async function removeDocument(
  owner: DocumentOwner,
  id: string,
): Promise<ActionResult> {
  const t = await getTexts();
  if (!isId(id) || !isOwner(owner)) return { error: t.errors.check };
  const { supabase } = await requireWorkspace();
  const { data, error } = await supabase.rpc("remove_document", {
    document: id,
  });
  if (error) return explain(t, error);
  // From here on nobody sees the document. If deleting its file fails, trying again works.
  const { data: files, error: failure } = await supabase.storage
    .from("documents")
    .remove([z.string().parse(data)]);
  // The storage reports no error when its rules refuse to delete a file.
  if (failure || files.length === 0) {
    console.error("Deleting a document failed", failure?.name);
    return { error: t.errors.failed };
  }
  goTo(`/${owner.type}s/${owner.id}?saved=document`);
}
