import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { redis, safeRedis } from "@/lib/redis";
import { createSession, hashPassword } from "@/lib/auth";
import { randomBytes } from "crypto";

export const runtime = "nodejs";

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

function loginRedirect(error: string) {
  return NextResponse.redirect(`${siteUrl()}/login?error=${encodeURIComponent(error)}`);
}

// Generate a unique username from a Google profile.
async function pickUsername(email: string, name?: string): Promise<string> {
  const base = (name || email.split("@")[0] || "user")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 24) || "user";
  // Try base, base + 4 random hex chars, etc.
  for (let i = 0; i < 6; i++) {
    const candidate = i === 0 ? base : `${base}${randomBytes(2).toString("hex")}`;
    const taken = await prisma.user.findUnique({ where: { username: candidate }, select: { id: true } });
    if (!taken) return candidate;
  }
  return `${base}${Date.now().toString(36).slice(-5)}`;
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError) return loginRedirect(`google_${oauthError}`);
  if (!code || !state) return loginRedirect("google_invalid_response");

  // Validate state (CSRF).
  let next = "/feed";
  try {
    const stored = await redis.get(`oauth:state:${state}`);
    if (!stored) return loginRedirect("google_state_expired");
    next = stored || "/feed";
    await redis.del(`oauth:state:${state}`);
  } catch {
    return loginRedirect("google_state_unavailable");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return loginRedirect("google_not_configured");

  // Exchange code for tokens.
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: `${siteUrl()}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) {
    console.error("[google-oauth] token exchange failed", await tokenRes.text());
    return loginRedirect("google_token_exchange_failed");
  }
  const tokenJson = (await tokenRes.json()) as { access_token: string; id_token?: string };

  // Fetch userinfo. (Equivalent to verifying id_token, simpler — Google returns verified data.)
  const userInfoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  if (!userInfoRes.ok) return loginRedirect("google_userinfo_failed");

  const profile = (await userInfoRes.json()) as {
    sub: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    given_name?: string;
    picture?: string;
  };

  if (!profile.email) return loginRedirect("google_no_email");
  if (profile.email_verified === false) return loginRedirect("google_email_not_verified");

  const email = profile.email.toLowerCase();

  // Find or create the user (linked by verified email).
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    const username = await pickUsername(email, profile.given_name || profile.name);
    // Random password — user can later add one via password-reset flow if needed.
    const passwordHash = await hashPassword(randomBytes(24).toString("hex"));
    user = await prisma.user.create({
      data: {
        email,
        username,
        displayName: profile.name || profile.given_name || username,
        avatarUrl: profile.picture || null,
        passwordHash,
      },
    });
  } else if (!user.avatarUrl && profile.picture) {
    // Backfill avatar if the existing account didn't have one.
    user = await prisma.user.update({
      where: { id: user.id },
      data: { avatarUrl: profile.picture },
    });
  }

  await createSession(user.id);

  // Best-effort: clear any extra state.
  await safeRedis(async (r) => r.del(`oauth:state:${state}`), 0);

  // Allow only relative paths to avoid open redirect.
  const target = next.startsWith("/") ? next : "/feed";
  return NextResponse.redirect(`${siteUrl()}${target}`);
}
