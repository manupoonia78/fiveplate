import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";

// POST   /api/users/[username]/block  — block (idempotent)
// DELETE /api/users/[username]/block  — unblock
//
// Required by App Store Review Guideline 1.2. Blocking also severs any
// existing follow in BOTH directions — leaving a follow edge intact would
// keep the blocked account in the blocker's follower list and keep feeding
// them notifications, which defeats the point.

async function resolve(username: string) {
  return prisma.user.findUnique({
    where: { username: username.toLowerCase() },
    select: { id: true, username: true },
  });
}

export async function POST(_req: NextRequest, { params }: { params: { username: string } }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const target = await resolve(params.username);
  if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (target.id === me.id) {
    return NextResponse.json({ error: "cannot_block_self" }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.block.upsert({
      where: { blockerId_blockedId: { blockerId: me.id, blockedId: target.id } },
      create: { blockerId: me.id, blockedId: target.id },
      update: {},
    }),
    // Drop follows in both directions.
    prisma.follow.deleteMany({
      where: {
        OR: [
          { followerId: me.id, followingId: target.id },
          { followerId: target.id, followingId: me.id },
        ],
      },
    }),
    // Clear notifications that either party generated for the other, so the
    // block takes effect on already-delivered activity too.
    prisma.notification.deleteMany({
      where: {
        OR: [
          { recipientId: me.id, actorId: target.id },
          { recipientId: target.id, actorId: me.id },
        ],
      },
    }),
  ]);

  return NextResponse.json({ blocked: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { username: string } }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const target = await resolve(params.username);
  if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });

  await prisma.block.deleteMany({
    where: { blockerId: me.id, blockedId: target.id },
  });

  // Unblocking does NOT restore the old follow edges — the user can follow
  // again deliberately.
  return NextResponse.json({ blocked: false });
}
