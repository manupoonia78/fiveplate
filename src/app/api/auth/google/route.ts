import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { safeRedis } from "@/lib/redis";

export const runtime = "nodejs";

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(`${siteUrl()}/login?error=google_not_configured`);
  }

  const url = new URL(req.url);
  const next = url.searchParams.get("next") || "/feed";

  // CSRF state — random token, stored in Redis with the post-login redirect target.
  const state = randomBytes(24).toString("hex");
  await safeRedis(async (r) => {
    await r.set(`oauth:state:${state}`, next, "EX", 60 * 10);
  }, undefined);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${siteUrl()}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
    state,
  });

  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}
