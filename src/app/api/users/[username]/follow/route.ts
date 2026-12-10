import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isBlockedBetween } from "@/lib/moderation";

export async function POST(_req: NextRequest, { params }: { params: { username: string } }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const target = await prisma.user.findUnique({ where: { username: params.username.toLowerCase() } });
  if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (target.id === me.id) return NextResponse.json({ error: "cannot_follow_self" }, { status: 400 });

  // A block stops the follow in both directions — otherwise the blocked
  // account could simply re-follow and keep appearing in the other's
  // follower list.
  if (await isBlockedBetween(me.id, target.id)) {
    return NextResponse.json({ error: "blocked" }, { status: 403 });
  }

  const existing = await prisma.follow.findUnique({
    where: { followerId_followingId: { followerId: me.id, followingId: target.id } },
  });
  if (existing) {
    await prisma.follow.delete({ where: { id: existing.id } });
    return NextResponse.json({ following: false });
  }
  await prisma.follow.create({ data: { followerId: me.id, followingId: target.id } });
  return NextResponse.json({ following: true });
}
