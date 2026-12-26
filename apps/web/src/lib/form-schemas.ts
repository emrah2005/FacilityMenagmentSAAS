import { z } from "zod";
import type { StaffTexts } from "@/lib/i18n/staff";

export const keysOf = <Key extends string>(options: Record<Key, string>) =>
  z.enum(Object.keys(options) as [Key, ...Key[]]);

export const text = (
  t: StaffTexts,
  min: number,
  max: number,
  message: string,
) => z.string().trim().min(min, message).max(max, t.errors.tooLong(max));

// An empty field is stored as null, not as empty text.
export const optionalText = (t: StaffTexts, max: number) =>
  z
    .string()
    .trim()
    .max(max, t.errors.tooLong(max))
    .transform((value) => value || null);

// An empty field becomes null. Other values must match, and keep the schema's own message.
export const optional = <Output>(schema: z.ZodType<Output, string>) =>
  z.string().transform((value, context): Output | null => {
    if (!value.trim()) return null;
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    for (const { message } of result.error.issues) {
      context.addIssue({ code: "custom", message });
    }
    return z.NEVER;
  });
