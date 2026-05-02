import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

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
