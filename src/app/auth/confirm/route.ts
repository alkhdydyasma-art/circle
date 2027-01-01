import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// Supabase email links that carry a one-time token_hash (the "Reset Password" email template
// points here). Unlike /auth/callback's ?code=…, verifying a token_hash does not need a cookie
// from the browser that asked for the email, so the link works from any browser or mail app
// (e.g. opened on the phone after requesting it on a laptop).
//   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/ar/reset-password
const TYPES: EmailOtpType[] = ["recovery", "invite", "magiclink", "email", "signup", "email_change"];

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const nextParam = url.searchParams.get("next") ?? "";
  // Only same-site paths under a locale — never an open redirect.
  const next = /^\/(ar|en)\/[a-z0-9/_-]*$/i.test(nextParam) ? nextParam : "/ar/reset-password";
  const lang = next.slice(1, 3);
  const origin = process.env.SITE_URL?.replace(/\/$/, "") ?? url.origin;

  if (tokenHash && type && TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, origin));
    console.error("[auth] confirm failed", error.message);
  }
  return NextResponse.redirect(new URL(`/${lang}/reset-password`, origin));
}
