import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

// POST /api/reports — file a report against a user, meal or comment.
// Required by App Store Review Guideline 1.2 (user-generated content).
//
// The reported content is snapshotted at report time so moderation still has
// the evidence if the author deletes it afterwards.

const Body = z.object({
  targetType: z.enum(["USER", "MEAL", "COMMENT"]),
  targetId: z.string().min(1),          // username | mealId | commentId
  reason: z.enum([
    "SPAM",
    "HARASSMENT",
    "HATE",
    "NUDITY",
    "VIOLENCE",
    "SELF_HARM",
    "MISINFORMATION",
    "IMPERSONATION",
    "OTHER",
  ]),
  note: z.string().max(500).optional(),
});

export async function POST(req: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // 20 reports/hour/user. Generous for a real user, tight enough that a
  // bad actor can't use the report queue itself as a harassment tool.
  const rl = await rateLimit(`report:${me.id}`, 20, 3600);
  if (!rl.ok) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body;
  try { body = Body.parse(await req.json()); }
  catch { return NextResponse.json({ error: "validation" }, { status: 400 }); }

  // Resolve the target into { reportedUserId, mealId, commentId, snapshot }.
  let reportedUserId: string;
  let mealId: string | null = null;
  let commentId: string | null = null;
  let snapshot: string | null = null;

  if (body.targetType === "USER") {
    const target = await prisma.user.findUnique({
      where: { username: body.targetId.toLowerCase() },
      select: { id: true, username: true, displayName: true, bio: true },
    });
    if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });
    reportedUserId = target.id;
    snapshot = `@${target.username} — ${target.displayName}${target.bio ? ` — ${target.bio}` : ""}`.slice(0, 600);
  } else if (body.targetType === "MEAL") {
    const meal = await prisma.mealLog.findUnique({
      where: { id: body.targetId },
      select: { id: true, userId: true, mealName: true, caption: true, imageUrl: true },
    });
    if (!meal) return NextResponse.json({ error: "not_found" }, { status: 404 });
    reportedUserId = meal.userId;
    mealId = meal.id;
    snapshot = `${meal.mealName}${meal.caption ? ` — ${meal.caption}` : ""}${meal.imageUrl ? ` — ${meal.imageUrl}` : ""}`.slice(0, 600);
  } else {
    const comment = await prisma.mealComment.findUnique({
      where: { id: body.targetId },
      select: { id: true, userId: true, mealId: true, text: true },
    });
    if (!comment) return NextResponse.json({ error: "not_found" }, { status: 404 });
    reportedUserId = comment.userId;
    mealId = comment.mealId;
    commentId = comment.id;
    snapshot = comment.text.slice(0, 600);
  }

  if (reportedUserId === me.id) {
    return NextResponse.json({ error: "cannot_report_self" }, { status: 400 });
  }

  // Idempotent per (reporter, target): re-reporting the same thing returns
  // the existing open report instead of spamming the queue with duplicates.
  const existing = await prisma.report.findFirst({
    where: {
      reporterId: me.id,
      targetType: body.targetType,
      reportedUserId,
      mealId,
      commentId,
      status: { in: ["PENDING", "REVIEWING"] },
    },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json({ report: { id: existing.id }, duplicate: true }, { status: 200 });
  }

  const report = await prisma.report.create({
    data: {
      reporterId: me.id,
      targetType: body.targetType,
      reportedUserId,
      mealId,
      commentId,
      snapshot,
      reason: body.reason,
      note: body.note ?? null,
    },
    select: { id: true, createdAt: true },
  });

  return NextResponse.json({ report, duplicate: false }, { status: 201 });
}
