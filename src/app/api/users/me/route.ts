import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { S3Client, DeleteObjectsCommand } from "@aws-sdk/client-s3";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, destroySession } from "@/lib/auth";

// Coerce a value to a number safely. Empty string / null / undefined become null.
const NumOrNull = z.preprocess((v) => {
  if (v === "" || v === null || v === undefined) return null;
  if (typeof v === "string") {
    const n = Number(v);
    return Number.isFinite(n) ? n : v; // pass through invalid → triggers validation error
  }
  return v;
}, z.number().min(0).max(20000).nullable().optional());

const Body = z.object({
  displayName: z.string().min(1).max(60).optional(),
  bio: z.string().max(200).optional().nullable(),
  city: z.string().max(60).optional().nullable(),
  country: z.string().max(2).optional(),
  avatarUrl: z.string().optional().nullable(),
  isVeg: z.boolean().optional(),
  dietaryTags: z.array(z.string().max(40)).max(10).optional(),
  dailyCalories: NumOrNull,
  dailyProteinG: NumOrNull,
  dailyCarbsG:   NumOrNull,
  dailyFatG:     NumOrNull,
});

function fmtZodError(err: z.ZodError) {
  return err.errors.map((e) => `${e.path.join(".") || "form"}: ${e.message}`).join(", ");
}

export async function PATCH(req: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (e: any) {
    return NextResponse.json({
      error: "validation",
      message: e instanceof z.ZodError ? fmtZodError(e) : "Bad input",
      details: e?.errors,
    }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: me.id },
    data: {
      ...(body.displayName !== undefined && { displayName: body.displayName.trim() }),
      ...(body.bio !== undefined && { bio: body.bio?.trim() || null }),
      ...(body.city !== undefined && { city: body.city?.trim() || null }),
      ...(body.country !== undefined && body.country && { country: body.country }),
      ...(body.avatarUrl !== undefined && { avatarUrl: body.avatarUrl || null }),
      ...(body.isVeg !== undefined && { isVeg: body.isVeg }),
      ...(body.dietaryTags !== undefined && { dietaryTags: body.dietaryTags }),
      // Calories must be integer in the DB; round if a decimal slipped through.
      ...(body.dailyCalories !== undefined && { dailyCalories: body.dailyCalories == null ? null : Math.round(body.dailyCalories) }),
      ...(body.dailyProteinG !== undefined && { dailyProteinG: body.dailyProteinG }),
      ...(body.dailyCarbsG   !== undefined && { dailyCarbsG: body.dailyCarbsG }),
      ...(body.dailyFatG     !== undefined && { dailyFatG: body.dailyFatG }),
    },
    select: {
      id: true, username: true, displayName: true, email: true, avatarUrl: true,
      bio: true, city: true, country: true, isVeg: true, dietaryTags: true,
      dailyCalories: true, dailyProteinG: true, dailyCarbsG: true, dailyFatG: true,
    },
  });
  return NextResponse.json({ user: updated });
}

// DELETE /api/users/me — Apple Review Guideline 5.1.1(v).
// Hard-deletes the user; Prisma cascades remove meals, follows, notifications, etc.
//
// Session revocation: web cookies are cleared via destroySession(). Mobile
// access/refresh tokens are signed JWTs; refresh ids live in Redis but are
// not indexed by user, so we cannot enumerate them here. Once the user row
// is gone, /auth/refresh and /auth/me both 401 because the uid no longer
// resolves to a user — naturally invalidating outstanding tokens.
export async function DELETE(_req: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Collect R2 object keys to clean up best-effort *after* the DB delete.
  const r2Keys: string[] = [];
  const publicBase = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
  const extractKey = (url: string | null | undefined) => {
    if (!url || !publicBase) return;
    if (url.startsWith(publicBase + "/")) r2Keys.push(url.slice(publicBase.length + 1));
  };
  extractKey(me.avatarUrl);
  try {
    const meals = await prisma.mealLog.findMany({
      where: { userId: me.id },
      select: { imageUrl: true },
    });
    for (const m of meals) extractKey(m.imageUrl);
  } catch { /* non-fatal */ }

  try {
    await prisma.user.delete({ where: { id: me.id } });
  } catch (e: any) {
    if (e?.code === "P2025") {
      // Already gone — idempotent.
      await destroySession();
      return NextResponse.json({ ok: true });
    }
    throw e;
  }

  await destroySession();

  // Best-effort R2 cleanup. Storage failure must not block deletion.
  if (r2Keys.length && process.env.R2_ACCOUNT_ID && process.env.R2_BUCKET) {
    try {
      const s3 = new S3Client({
        region: "auto",
        endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: process.env.R2_ACCESS_KEY_ID!,
          secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
        },
      });
      // DeleteObjects caps at 1000 keys per request.
      for (let i = 0; i < r2Keys.length; i += 1000) {
        const batch = r2Keys.slice(i, i + 1000);
        await s3.send(new DeleteObjectsCommand({
          Bucket: process.env.R2_BUCKET!,
          Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
        }));
      }
    } catch (err) {
      console.warn("[users/me DELETE] R2 cleanup failed", err);
    }
  }

  return NextResponse.json({ ok: true });
}
