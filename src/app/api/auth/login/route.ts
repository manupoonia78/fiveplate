import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword, createSession, issueTokens } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";

const Body = z.object({
  emailOrUsername: z.string().min(3),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") ?? "unknown";
  const rl = await rateLimit(`login:${ip}`, 10, 60);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  let body;
  try { body = Body.parse(await req.json()); }
  catch { return NextResponse.json({ error: "validation" }, { status: 400 }); }

  const id = body.emailOrUsername.toLowerCase();
  const user = await prisma.user.findFirst({
    where: { OR: [{ email: id }, { username: id }] },
  });
  if (!user) return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  const ok = await verifyPassword(body.password, user.passwordHash);
  if (!ok) return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });

  await createSession(user.id);
  const tokens = await issueTokens(user.id);
  return NextResponse.json({
    user: {
      id: user.id, username: user.username, email: user.email,
      displayName: user.displayName, avatarUrl: user.avatarUrl,
    },
    access: tokens.access,
    refresh: tokens.refresh,
    accessTtl: tokens.accessTtl,
    refreshTtl: tokens.refreshTtl,
  });
}
