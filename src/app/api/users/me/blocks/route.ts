import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";

// GET /api/users/me/blocks — accounts the current user has blocked.
// Backs the "Blocked accounts" screen in mobile settings, which is where a
// reviewer looks to confirm blocking is real and reversible.
export async function GET(_req: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const rows = await prisma.block.findMany({
    where: { blockerId: me.id },
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      blocked: {
        select: { id: true, username: true, displayName: true, avatarUrl: true },
      },
    },
  });

  return NextResponse.json({
    users: rows.map((r) => ({ ...r.blocked, blockedAt: r.createdAt })),
  });
}
