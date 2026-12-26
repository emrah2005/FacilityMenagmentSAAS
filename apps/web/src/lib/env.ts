import { z } from "zod";

const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);

// Optional so that the app builds without a database. Nobody can sign in then.
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .startsWith(
        "sb_publishable_",
        "Must be a publishable key. Secret keys bypass RLS and would be exposed to the browser.",
      )
      .optional(),
  ),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export function parsePublicEnv(
  source: Record<string, string | undefined>,
): PublicEnv {
  const result = publicEnvSchema.safeParse(source);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
