import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyAppleIdToken, findOrCreateSocialUser } from "@/lib/socialAuth";
import { createSession, issueTokens } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

const Body = z.object({
  idToken: z.string().min(20),
  displayName: z.string().max(60).optional(),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") ?? "unknown";
  const rl = await rateLimit(`apple-auth:${ip}`, 20, 60);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  let body;
  try { body = Body.parse(await req.json()); }
  catch { return NextResponse.json({ error: "validation" }, { status: 400 }); }

  const identity = await verifyAppleIdToken(body.idToken);
  if (!identity) return NextResponse.json({ error: "invalid_id_token" }, { status: 401 });

  const user = await findOrCreateSocialUser(identity, body.displayName);
  await createSession(user.id);
  const tokens = await issueTokens(user.id);
  return NextResponse.json({
    user: {
      id: user.id, username: user.username, email: user.email,
      displayName: user.displayName, avatarUrl: user.avatarUrl,
    },
    ...tokens,
  });
}
