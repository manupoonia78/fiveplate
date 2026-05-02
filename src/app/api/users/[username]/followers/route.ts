import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: { username: string } }) {
  const user = await prisma.user.findUnique({
    where: { username: params.username.toLowerCase() },
    select: { id: true, username: true, displayName: true },
  });
  if (!user) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const me = await getCurrentUser();
  const follows = await prisma.follow.findMany({
    where: { followingId: user.id },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      follower: {
        select: {
          id: true, username: true, displayName: true, avatarUrl: true, city: true, bio: true,
          currentStreak: true, totalMeals: true,
        },
      },
    },
  });

  const users = follows.map((f) => f.follower);

  // Mark which of these the current viewer follows.
  let followingSet: Set<string> = new Set();
  if (me) {
    const ids = users.map((u) => u.id);
    const mine = await prisma.follow.findMany({
      where: { followerId: me.id, followingId: { in: ids } },
      select: { followingId: true },
    });
    followingSet = new Set(mine.map((m) => m.followingId));
  }

  return NextResponse.json({
    target: { username: user.username, displayName: user.displayName },
    users: users.map((u) => ({ ...u, isFollowing: followingSet.has(u.id), isMe: me?.id === u.id })),
  });
}
