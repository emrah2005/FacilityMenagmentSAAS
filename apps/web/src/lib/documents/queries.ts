import "server-only";
import { z } from "zod";
import { listAll } from "@/lib/records";
import { kindSchema, type DocumentOwner } from "./schemas";

const documentSchema = z.object({
  id: z.string(),
  kind: kindSchema,
  title: z.string(),
  mime_type: z.enum(["application/pdf", "image/jpeg"]),
  expires_on: z.string().nullable(),
  uploader_name: z.string().nullable(),
  created_at: z.string(),
});

export type Document = z.infer<typeof documentSchema>;

export const listDocuments = (owner: DocumentOwner) =>
  listAll("documents", documentSchema, (query) =>
    query
      .eq(`${owner.type}_id`, owner.id)
      .order("created_at", { ascending: false }),
  );
