import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";

const RegisterSchema = z.object({
  token: z.string().min(32).max(400),
  platform: z.enum(["ios", "android"]),
  bundleId: z.string().max(200).optional(),
  sandbox: z.boolean().optional(),
});

// POST /api/devices — register (or re-register) this install's push token.
// Called on every cold start once the user is signed in: cheap, and it keeps
// `lastSeenAt` fresh so stale installs can be pruned later.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = RegisterSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body", detail: parsed.error.flatten() }, { status: 400 });
  }
  const { token, platform, bundleId, sandbox } = parsed.data;

  // Upsert on `token`, not on (userId, token): if this device previously
  // belonged to another account, ownership must move rather than duplicate —
  // otherwise the old owner keeps getting this phone's pushes.
  await prisma.deviceToken.upsert({
    where: { token },
    create: { userId: user.id, token, platform, bundleId, sandbox: sandbox ?? false },
    update: { userId: user.id, platform, bundleId, sandbox: sandbox ?? false, lastSeenAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}

// DELETE /api/devices?token=… — drop this install's token. Called on sign-out
// so a shared phone stops receiving the previous user's pushes.
export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const token = req.nextUrl.searchParams.get("token");
  if (!token) return NextResponse.json({ error: "missing_token" }, { status: 400 });

  await prisma.deviceToken.deleteMany({ where: { token, userId: user.id } });
  return NextResponse.json({ ok: true });
}
