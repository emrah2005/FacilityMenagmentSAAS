import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const membershipSchema = z.object({
  organization: z.object({ id: z.string(), name: z.string() }),
  role: z.object({
    name: z.string(),
    permissions: z.array(z.object({ key: z.string() })),
  }),
});

// Sends signed-out visitors to the sign-in page.
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data } = (await supabase?.auth.getClaims()) ?? {};
  if (!supabase || !data?.claims) redirect("/sign-in");
  return { supabase, id: data.claims.sub };
});

// Returns the signed-in person with their company, or null when they have none yet.
export const getWorkspace = cache(async () => {
  const { supabase, id } = await requireUser();
  const [profile, membership] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name")
      .eq("user_id", id)
      .maybeSingle(),
    supabase
      .from("organization_members")
      .select(
        // Names the link, because member_properties also connects these two tables.
        "organization:organizations!organization_members_organization_id_fkey(id, name), role:roles(name, permissions:role_permissions(key:permission_key))",
      )
      .eq("user_id", id)
      .order("created_at")
      .limit(1)
      .maybeSingle(),
  ]);
  if (profile.error) throw profile.error;
  if (membership.error) throw membership.error;
  if (!membership.data) return null;

  const { organization, role } = membershipSchema.parse(membership.data);
  const permissions = new Set(role.permissions.map(({ key }) => key));
  return {
    supabase,
    organization,
    role: role.name,
    // Decides which buttons to show. The database checks every change again.
    can: (permission: string) => permissions.has(permission),
    name: z.string().nullish().parse(profile.data?.full_name),
  };
});

// True for somebody who was deactivated. Row Level Security hides their company, so
// without this question they would look like a new user.
export const isAccessOff = cache(async () => {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("is_access_off");
  if (error) throw error;
  return z.boolean().parse(data);
});

export async function requireWorkspace() {
  const workspace = await getWorkspace();
  if (!workspace) redirect((await isAccessOff()) ? "/no-access" : "/welcome");
  return workspace;
}
