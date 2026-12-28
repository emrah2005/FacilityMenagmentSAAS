import "server-only";
import { z } from "zod";
import { createVisitorClient } from "@/lib/supabase/server";
import { requireUser } from "./session";

// What a person sees before they have an account. Null for a link that does not work.
export async function findInvitation(token: string) {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const supabase = await createVisitorClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("read_invitation", { token });
  if (error) throw error;
  return z
    .object({ company: z.string(), name: z.string(), email: z.string() })
    .nullable()
    .parse(data);
}

// Invitations for the confirmed address of the signed-in person.
export async function listMyInvitations() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("my_invitations");
  if (error) throw error;
  return z.array(z.object({ id: z.string(), company: z.string() })).parse(data);
}
