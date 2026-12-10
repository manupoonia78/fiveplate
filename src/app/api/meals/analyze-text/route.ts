import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { analyzeMeal } from "@/lib/ai/analyzeMeal";
import { rateLimit } from "@/lib/ratelimit";

// Photo-less logging: the user types what they ate and how much, and Gemini
// returns the same full nutrient profile the camera flow produces — macros
// AND fiber / sugar / sodium. This is the only analyze path with no image, so
// it skips the R2 fetch and the SSRF guard entirely.
//
// POST { name: string, portion?: string }
//   → { analysis: FoodAnalysis & { analyzer, cacheSource, standardServingG } }

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Shares the camera flow's budget — 20 analyses per user per day.
  const rl = await rateLimit(`analyze:${user.id}`, 20, 60 * 60 * 24);
  if (!rl.ok) return NextResponse.json({ error: "daily_limit_reached" }, { status: 429 });

  let body: { name?: unknown; portion?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "missing_input" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 200) : "";
  const portion = typeof body.portion === "string" ? body.portion.trim().slice(0, 120) : "";

  if (!name) return NextResponse.json({ error: "missing_input" }, { status: 400 });

  let analysis;
  try {
    analysis = await analyzeMeal(null, "image/jpeg", name, portion || undefined);
  } catch (e) {
    return NextResponse.json(
      { error: "ai_failed", message: e instanceof Error ? e.message : "AI analysis failed" },
      { status: 502 },
    );
  }

  // "not_food" is an image-only verdict, but the model can still emit it for a
  // nonsense string. Same contract as the photo route so clients share code.
  if (analysis.error === "not_food") {
    return NextResponse.json({ error: "not_food" }, { status: 422 });
  }

  return NextResponse.json({ imageUrl: null, analysis });
}
