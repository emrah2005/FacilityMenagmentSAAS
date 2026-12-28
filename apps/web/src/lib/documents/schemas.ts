import { z } from "zod";
import { keysOf, optional, text } from "@/lib/form-schemas";
import { staffTexts, type StaffTexts } from "@/lib/i18n/staff";

// The largest file that the storage accepts.
export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;

export const kindSchema = keysOf(staffTexts("en").documents.kinds);
export type DocumentKind = z.infer<typeof kindSchema>;

export type DocumentOwner = { type: "contractor" | "asset"; id: string };

// Everybody may see the equipment, but not what a contractor is paid.
export const kindsFor = (owner: DocumentOwner["type"]) =>
  kindSchema.options.filter(
    (kind) =>
      owner === "contractor" || (kind !== "contract" && kind !== "invoice"),
  );

export const documentSchema = (t: StaffTexts) =>
  z.object({
    title: text(t, 2, 160, t.documents.errors.name),
    kind: kindSchema,
    expiresOn: optional(z.iso.date(t.documents.errors.date)),
  });
