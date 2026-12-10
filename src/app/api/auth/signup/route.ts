import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, createSession, issueTokens } from "@/lib/auth";

const Body = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  username: z.string().min(3).max(30).regex(/^[a-z0-9_]+$/i, "alphanumeric/underscore only"),
  displayName: z.string().min(1).max(60).optional(),
  city: z.string().max(60).optional(),
});

export async function POST(req: NextRequest) {
  let body;
  try { body = Body.parse(await req.json()); }
  catch (e: any) { return NextResponse.json({ error: "validation", details: e.errors }, { status: 400 }); }

  const email = body.email.toLowerCase();
  const username = body.username.toLowerCase();

  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { username }] },
  });
  if (existing) {
    return NextResponse.json({ error: "user_exists" }, { status: 409 });
  }

  const passwordHash = await hashPassword(body.password);
  const user = await prisma.user.create({
    data: {
      email,
      username,
      displayName: body.displayName || username,
      passwordHash,
      city: body.city,
    },
    select: { id: true, username: true, email: true, displayName: true, avatarUrl: true },
  });

  await createSession(user.id);
  const tokens = await issueTokens(user.id);
  return NextResponse.json({
    user,
    access: tokens.access,
    refresh: tokens.refresh,
    accessTtl: tokens.accessTtl,
    refreshTtl: tokens.refreshTtl,
  });
}
