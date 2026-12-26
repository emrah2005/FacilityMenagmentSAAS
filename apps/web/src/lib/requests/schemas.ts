import { z } from "zod";
import type { ResidentTexts } from "@/lib/i18n/resident";
import { keysOf, optional } from "@/lib/form-schemas";

export const requestKeySchema = z.string().regex(/^[0-9a-f]{64}$/);

export const requestSchema = (t: ResidentTexts) =>
  z.object({
    description: z
      .string()
      .trim()
      .min(5, t.errors.problem)
      .max(2000, t.errors.tooLong),
    category: keysOf(t.categories),
    name: z.string().trim().max(100, t.errors.tooLong),
    email: optional(z.email(t.errors.email).max(254, t.errors.tooLong)),
    phone: optional(
      z
        .string()
        .trim()
        .regex(/^[0-9+()/ .-]{6,30}$/, t.errors.phone),
    ),
  });

export const replySchema = (t: ResidentTexts) =>
  z.object({
    body: z
      .string()
      .trim()
      .min(1, t.errors.message)
      .max(2000, t.errors.tooLong),
  });
