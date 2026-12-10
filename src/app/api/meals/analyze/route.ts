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

  // Mobile path: client uploaded directly to R2 and sends { imageUrl } as JSON.
  // Web still posts multipart/form-data — kept verbatim below.
  const ctype = req.headers.get("content-type") || "";
  if (ctype.includes("application/json")) {
    return handleJson(req);
  }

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
    analysis = await analyzeMeal(base64, mime, dishHint);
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

async function handleJson(req: NextRequest) {
  let body: { imageUrl?: unknown; caption?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "missing_input" }, { status: 400 });
  }

  const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
  const dishHintRaw = typeof body.caption === "string" ? body.caption.trim() : "";
  const dishHint = dishHintRaw.length > 200 ? dishHintRaw.slice(0, 200) : dishHintRaw;

  if (!imageUrl) {
    return NextResponse.json({ error: "missing_input" }, { status: 400 });
  }

  // SSRF guard: only fetch URLs from our own R2 public bucket.
  const r2Base = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
  if (!r2Base || !imageUrl.startsWith(r2Base + "/")) {
    return NextResponse.json({ error: "missing_input" }, { status: 400 });
  }

  let res: Response;
  try {
    res = await fetch(imageUrl, { redirect: "error" });
  } catch {
    return NextResponse.json({ error: "missing_input" }, { status: 400 });
  }
  if (!res.ok) {
    return NextResponse.json({ error: "missing_input" }, { status: 400 });
  }

  // Cap at 8MB, matching the multipart path. Use Content-Length when present;
  // otherwise stream and bail once we cross the limit.
  const MAX = 8 * 1024 * 1024;
  const declaredLen = Number(res.headers.get("content-length") || 0);
  if (declaredLen && declaredLen > MAX) {
    return NextResponse.json({ error: "image_too_large" }, { status: 413 });
  }
  const ab = await res.arrayBuffer();
  if (ab.byteLength > MAX) {
    return NextResponse.json({ error: "image_too_large" }, { status: 413 });
  }
  const buf = Buffer.from(ab);
  const base64 = buf.toString("base64");
  const mime = (res.headers.get("content-type") || "image/jpeg").split(";")[0].trim() || "image/jpeg";

  let analysis;
  try {
    analysis = await analyzeMeal(base64, mime, dishHint);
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
