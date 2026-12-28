import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./config";

// For pages without an account. It ignores a session in the same browser, because staff
// who open a resident's link must see what the resident sees.
export async function createVisitorClient() {
  const config = getSupabaseConfig();
  if (!config) return null;
  await io();
  return createPlainClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function createClient() {
  const cookieStore = await cookies();
  const config = getSupabaseConfig();
  if (!config) return null;

  // The client reads the clock to check the session, which must not happen in a prerender.
  await io();

  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. proxy.ts refreshes the session.
        }
      },
    },
  });
}
