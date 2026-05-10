import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

// Returns the people the signed-in user follows. Optional ?q= prefix-filters
// by displayName / username so the @mention picker can do client-side
// narrowing without a fresh request per keystroke.
export async function GET(req: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const q = (new URL(req.url).searchParams.get("q") || "").trim();

  const follows = await prisma.follow.findMany({
    where: {
      followerId: me.id,
      ...(q.length >= 1 && {
        following: {
          OR: [
            { username: { contains: q, mode: "insensitive" } },
            { displayName: { contains: q, mode: "insensitive" } },
          ],
        },
      }),
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      following: {
        select: { id: true, username: true, displayName: true, avatarUrl: true },
      },
    },
  });

  return NextResponse.json({
    users: follows.map((f) => f.following),
  });
}
