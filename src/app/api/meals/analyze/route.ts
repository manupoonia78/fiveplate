import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { analyzeFood } from "@/lib/ai/analyzeFood";
import { saveUpload } from "@/lib/upload";
import { rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Per-spec: 20 analyses / user / day.
  const rl = await rateLimit(`analyze:${user.id}`, 20, 60 * 60 * 24);
  if (!rl.ok) return NextResponse.json({ error: "daily_limit_reached" }, { status: 429 });

  const form = await req.formData();
  const file = form.get("image");
  const rawName = (form.get("name") ?? "").toString().trim();

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "missing_image" }, { status: 400 });
  }
  // Name is just a hint to the AI — we don't require it. Cap length so we
  // don't ship an absurd prompt; otherwise accept any script (Hindi, etc.)
  // or extra context the user wants to add.
  const dishHint = rawName.length > 200 ? rawName.slice(0, 200) : rawName;
  if (file.size > 8 * 1024 * 1024) {
    return NextResponse.json({ error: "image_too_large" }, { status: 413 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const ext = (file.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
  const imageUrl = await saveUpload(buf, ext);

  const base64 = buf.toString("base64");

  let analysis;
  try {
    analysis = await analyzeFood(base64, file.type || "image/jpeg", dishHint);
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
