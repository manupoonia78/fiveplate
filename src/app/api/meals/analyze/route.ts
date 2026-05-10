import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { analyzeMeal } from "@/lib/ai/analyzeMeal";
import { saveUpload } from "@/lib/upload";
import { rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";
// New analyzer fans out into multiple Gemini calls (vision + batch embed +
// per-item macros + retries). Default Vercel Hobby cap is 10s — bump to
// 60s so worst-case cold-cache vision logs don't time out.
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Per-spec: 20 analyses / user / day.
  const rl = await rateLimit(`analyze:${user.id}`, 20, 60 * 60 * 24);
  if (!rl.ok) return NextResponse.json({ error: "daily_limit_reached" }, { status: 429 });

  const form = await req.formData();
  const file = form.get("image");
  const rawName = (form.get("name") ?? "").toString().trim();

  const hasFile = file instanceof File;
  const dishHint = rawName.length > 200 ? rawName.slice(0, 200) : rawName;

  if (!hasFile && !dishHint) {
    return NextResponse.json({ error: "missing_input" }, { status: 400 });
  }

  let imageUrl: string | null = null;
  let base64: string | null = null;
  let mime = "image/jpeg";
  if (hasFile) {
    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json({ error: "image_too_large" }, { status: 413 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const ext = (file.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
    imageUrl = await saveUpload(buf, ext);
    base64 = buf.toString("base64");
    mime = file.type || "image/jpeg";
  }

  let analysis;
  try {
    analysis = await analyzeMeal(base64, mime, dishHint, { userId: user.id });
  } catch (e) {
    return NextResponse.json(
      { error: "ai_failed", message: e instanceof Error ? e.message : "AI analysis failed", imageUrl },
      { status: 502 },
    );
  }

  if (analysis.error === "not_food") {
    return NextResponse.json({ error: "not_food", imageUrl }, { status: 422 });
  }
  return NextResponse.json({ imageUrl, analysis });
}
