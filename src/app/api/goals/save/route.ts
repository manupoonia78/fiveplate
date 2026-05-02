import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const Body = z.object({
  // Survey
  goalType: z.enum(["lose", "maintain", "gain", "recomp"]),
  sex: z.enum(["male", "female", "other"]),
  age: z.number().int().min(13).max(100),
  heightCm: z.number().min(100).max(230),
  weightKg: z.number().min(30).max(300),
  bodyType: z.enum(["thin", "average", "athletic", "heavy"]),
  activityLevel: z.enum(["sedentary", "light", "moderate", "active", "very_active"]),
  targetWeightKg: z.number().min(30).max(300),
  targetTimeWeeks: z.number().int().min(1).max(104),
  // Final macros (possibly user-edited)
  dailyCalories: z.number().min(800).max(8000),
  dailyProteinG: z.number().min(0).max(500),
  dailyCarbsG:   z.number().min(0).max(1000),
  dailyFatG:     z.number().min(0).max(400),
  // Narrative
  planSummary: z.string().max(2000).optional(),
  planTips: z.array(z.string().max(400)).max(8).optional(),
  planWarnings: z.array(z.string().max(400)).max(5).optional(),
}).passthrough(); // tolerate extra lifestyle fields the survey may add later

export async function POST(req: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let b: z.infer<typeof Body>;
  try {
    b = Body.parse(await req.json());
  } catch (e: any) {
    return NextResponse.json({ error: "validation", details: e?.errors }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: me.id },
    data: {
      goalType: b.goalType,
      sex: b.sex,
      age: b.age,
      heightCm: b.heightCm,
      weightKg: b.weightKg,
      bodyType: b.bodyType,
      activityLevel: b.activityLevel,
      targetWeightKg: b.targetWeightKg,
      targetTimeWeeks: b.targetTimeWeeks,
      dailyCalories: Math.round(b.dailyCalories),
      dailyProteinG: b.dailyProteinG,
      dailyCarbsG:   b.dailyCarbsG,
      dailyFatG:     b.dailyFatG,
      planSummary: b.planSummary ?? null,
      planTips: b.planTips ?? [],
      planWarnings: b.planWarnings ?? [],
      goalsSetAt: new Date(),
    },
    select: {
      goalType: true, dailyCalories: true, dailyProteinG: true, dailyCarbsG: true, dailyFatG: true,
      planSummary: true, planTips: true, planWarnings: true, goalsSetAt: true,
    },
  });
  return NextResponse.json({ user: updated });
}
