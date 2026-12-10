import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { classifyCapture } from "@/lib/ai/classifyCapture";
import { analyzeMeal } from "@/lib/ai/analyzeMeal";
import { analyzeCoffee } from "@/lib/ai/analyzeCoffee";
import { analyzeAlcohol } from "@/lib/ai/analyzeAlcohol";

export const runtime = "nodejs";
// Classifier + the food fan-out (vision → embed → macros) in one request.
export const maxDuration = 60;

/*
 * One shutter, three flows.
 *
 * The app no longer asks the user whether they're photographing a plate, a
 * coffee or a beer — it looks. This route classifies the photo once and then
 * hands it to whichever specialised analyzer applies, returning a tagged
 * union the client switches on.
 *
 * Mobile/JSON only (image already in R2). The old /analyze and
 * /analyze-coffee routes stay exactly as they are: the web app still uses
 * them, and a client that knows what it's got shouldn't pay for a classifier.
 */

const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Shares the daily analysis budget with the other analyzers — one photo is
  // one analysis regardless of which flow it lands in.
  const rl = await rateLimit(`analyze:${user.id}`, 20, 60 * 60 * 24);
  if (!rl.ok) return NextResponse.json({ error: "daily_limit_reached" }, { status: 429 });

  let body: { imageUrl?: unknown; caption?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "missing_input" }, { status: 400 }); }

  const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
  const hintRaw = typeof body.caption === "string" ? body.caption.trim() : "";
  const hint = hintRaw.slice(0, 200);
  if (!imageUrl) return NextResponse.json({ error: "missing_input" }, { status: 400 });

  // SSRF guard: only ever fetch from our own R2 public bucket.
  const r2Base = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
  if (!r2Base || !imageUrl.startsWith(r2Base + "/")) {
    return NextResponse.json({ error: "missing_input" }, { status: 400 });
  }

  let res: Response;
  try { res = await fetch(imageUrl, { redirect: "error" }); }
  catch { return NextResponse.json({ error: "missing_input" }, { status: 400 }); }
  if (!res.ok) return NextResponse.json({ error: "missing_input" }, { status: 400 });

  const declaredLen = Number(res.headers.get("content-length") || 0);
  if (declaredLen && declaredLen > MAX_BYTES) {
    return NextResponse.json({ error: "image_too_large" }, { status: 413 });
  }
  const ab = await res.arrayBuffer();
  if (ab.byteLength > MAX_BYTES) {
    return NextResponse.json({ error: "image_too_large" }, { status: 413 });
  }
  const base64 = Buffer.from(ab).toString("base64");
  const mime = (res.headers.get("content-type") || "image/jpeg").split(";")[0].trim()
    || "image/jpeg";

  const classification = await classifyCapture(base64, mime, hint);
  // The hint the user typed always wins over the classifier's label as the
  // analyzer's dish hint — it's what they said the thing is called.
  const analyzerHint = hint || classification.label || "";

  try {
    if (classification.kind === "coffee") {
      const analysis = await analyzeCoffee(base64, mime, analyzerHint);
      return NextResponse.json({ kind: "coffee", imageUrl, classification, analysis });
    }

    if (classification.kind === "alcohol") {
      const analysis = await analyzeAlcohol(base64, mime, analyzerHint);
      return NextResponse.json({ kind: "alcohol", imageUrl, classification, analysis });
    }

    // "unknown" still goes down the food path: the food analyzer has its own
    // not_food detection with far more context than a 40-token classifier,
    // and it's the one that produces the good error message.
    const analysis = await analyzeMeal(base64, mime, analyzerHint);
    if (analysis.error === "not_food") {
      return NextResponse.json({ error: "not_food", imageUrl }, { status: 422 });
    }
    return NextResponse.json({ kind: "food", imageUrl, classification, analysis });
  } catch (e) {
    return NextResponse.json(
      {
        error: "ai_failed",
        message: e instanceof Error ? e.message : "AI analysis failed",
        imageUrl,
      },
      { status: 502 },
    );
  }
}
