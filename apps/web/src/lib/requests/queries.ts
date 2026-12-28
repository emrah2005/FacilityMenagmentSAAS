import "server-only";
import { cache } from "react";
import { z } from "zod";
import { keysOf } from "@/lib/form-schemas";
import { residentTexts } from "@/lib/i18n/resident";
import { createClient } from "@/lib/supabase/server";
import { requestKeySchema } from "./schemas";

const placeSchema = z.object({
  company: z.string(),
  property: z.string(),
  building: z.string().nullable(),
  space_kind: z.enum(["floor", "unit", "common_area"]).nullable(),
  space_label: z.string().nullable(),
  space_level: z.number().nullable(),
});

export type ReportPlace = z.infer<typeof placeSchema>;

const publicStatus = keysOf(residentTexts("en").statuses);

const requestSchema = z.object({
  number: z.number(),
  company: z.string(),
  property: z.string(),
  description: z.string(),
  status: publicStatus,
  can_reply: z.boolean(),
  created_at: z.string(),
  photos: z.array(
    z.object({ id: z.string(), from_you: z.boolean(), at: z.string() }),
  ),
  updates: z.array(
    z.object({
      at: z.string(),
      status: publicStatus.nullable(),
      message: z.string().nullable(),
      from_you: z.boolean(),
    }),
  ),
});

async function read<Schema extends z.ZodType>(
  name: "read_qr_code" | "track_request",
  parameter: string,
  key: string,
  schema: Schema,
) {
  if (!requestKeySchema.safeParse(key).success) return null;
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc(name, { [parameter]: key });
  if (error) throw error;
  return data ? schema.parse(data) : null;
}

export const findReportPlace = cache((token: string) =>
  read("read_qr_code", "qr_token", token, placeSchema),
);
export const findRequest = cache((key: string) =>
  read("track_request", "request_key", key, requestSchema),
);
