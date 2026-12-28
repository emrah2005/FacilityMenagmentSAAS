import "server-only";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import type { requireWorkspace } from "@/lib/auth/session";
import type { StaffTexts } from "@/lib/i18n/staff";

type Supabase = Awaited<ReturnType<typeof requireWorkspace>>["supabase"];

// A form remembers when its record was last changed. The save asks the database for
// the same moment, so it never overwrites what somebody else saved in between.
export const isVersion = (version: string) =>
  z.iso.datetime({ offset: true }).safeParse(version).success;

// Explains why a save found no record: somebody changed it, or it cannot be changed.
export async function explainNoMatch(
  supabase: Supabase,
  table:
    | "properties"
    | "buildings"
    | "spaces"
    | "work_orders"
    | "contractors"
    | "assets"
    | "maintenance_plans",
  id: string,
  version: string,
  t: StaffTexts,
  refused: string,
): Promise<ActionResult> {
  const { data, error } = await supabase
    .from(table)
    .select("updated_at")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("Reading a record failed", error.code);
    return { error: t.errors.failed };
  }
  const changed = data !== null && data.updated_at !== version;
  return { error: changed ? t.errors.changed : refused };
}
