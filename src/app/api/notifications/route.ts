import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";

// GET /api/notifications — recent notifications for the current user, plus
// unread count. Cheap enough to call on every feed render.
export async function GET(_req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { recipientId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        actor: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
        meal:  { select: { id: true, mealName: true, imageUrl: true } },
      },
    }),
    prisma.notification.count({ where: { recipientId: user.id, readAt: null } }),
  ]);

  return NextResponse.json({ items, unreadCount });
}

// POST /api/notifications — mark all as read. Optional `ids` body to mark a
// specific subset; otherwise marks everything unread.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let ids: string[] | undefined;
  try {
    const body = await req.json().catch(() => ({}));
    if (Array.isArray(body?.ids)) ids = body.ids.filter((x: unknown) => typeof x === "string");
  } catch { /* empty body is fine */ }

  await prisma.notification.updateMany({
    where: {
      recipientId: user.id,
      readAt: null,
      ...(ids && ids.length > 0 ? { id: { in: ids } } : {}),
    },
    data: { readAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}
