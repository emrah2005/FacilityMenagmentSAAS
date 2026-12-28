import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Opened from the email for a new password or for a new account. The link works once and
// expires. Both end with choosing a password: only then is it certain that the password
// belongs to the owner of the address, and not to somebody who used the address before.
// Supabase's standard email sends a code, which works only in the browser that asked
// for it. Our own template in supabase/templates sends a token hash instead.
// The redirects are relative on purpose: request.url can name another host, such as
// localhost instead of 127.0.0.1, and the new session cookie would not be sent there.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  const supabase = await createClient();

  if (supabase && code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) redirect("/reset-password");
  } else if (
    supabase &&
    tokenHash &&
    (type === "recovery" || type === "email")
  ) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) redirect("/reset-password");
  }
  redirect("/forgot-password?link=invalid");
}
