import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { computeBaseline, paceWarning, GoalSurvey } from "@/lib/goals";
import { generateNarrative } from "@/lib/ai/goalNarrative";

const Body = z.object({
  goalType: z.enum(["lose", "maintain", "gain", "recomp"]),
  sex: z.enum(["male", "female", "other"]),
  age: z.number().int().min(13).max(100),
  heightCm: z.number().min(100).max(230),
  weightKg: z.number().min(30).max(300),
  bodyType: z.enum(["thin", "average", "athletic", "heavy"]),
  activityLevel: z.enum(["sedentary", "light", "moderate", "active", "very_active"]),
  targetWeightKg: z.number().min(30).max(300),
  targetTimeWeeks: z.number().int().min(1).max(104),
  isVeg: z.boolean().optional(),

  // New optional lifestyle fields used to personalize the AI narrative.
  dietPreference: z.enum(["omnivore", "eggetarian", "vegetarian", "vegan", "pescatarian"]).optional(),
  trainingType: z.enum(["none", "cardio", "resistance", "mixed", "sport"]).optional(),
  mealsPerDay: z.number().int().min(2).max(6).optional(),
  sleepHours: z.number().min(3).max(12).optional(),
  cuisine: z.string().max(40).optional(),
  healthConditions: z.array(z.string().max(30)).max(6).optional(),
  dislikedFoods: z.string().max(200).optional(),
});

export async function POST(req: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: GoalSurvey;
  try {
    body = Body.parse(await req.json()) as GoalSurvey;
  } catch (e: any) {
    return NextResponse.json({ error: "validation", details: e?.errors }, { status: 400 });
  }

  const baseline = computeBaseline(body);
  const builtInWarning = paceWarning(body, baseline);
  const narrative = await generateNarrative(body, baseline);
  const warnings = [...(builtInWarning ? [builtInWarning] : []), ...(narrative.warnings ?? [])];

  return NextResponse.json({
    survey: body,
    baseline,
    narrative: {
      summary: narrative.summary,
      tips: narrative.tips,
      warnings,
    },
  });
}
