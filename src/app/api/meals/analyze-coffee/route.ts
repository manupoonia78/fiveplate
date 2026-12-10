import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { analyzeCoffee } from "@/lib/ai/analyzeCoffee";
import { saveUpload } from "@/lib/upload";
import { rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";
// Coffee analyzer is a single Gemini call (no embed/fanout), so it returns
// faster than the meal analyzer, but we still allow headroom for cold starts.
export const maxDuration = 30;

// Same shape as /api/meals/analyze but routes to analyzeCoffee. Kept as a
// sibling endpoint instead of a ?kind=coffee flag so the request validation,
// response shape, and rate-limit budget can evolve independently from the
// meal path.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Looser daily cap — people log multiple coffees a day.
  const rl = await rateLimit(`analyze-coffee:${user.id}`, 40, 60 * 60 * 24);
  if (!rl.ok) return NextResponse.json({ error: "daily_limit_reached" }, { status: 429 });

  const ctype = req.headers.get("content-type") || "";
  if (ctype.includes("application/json")) {
    return handleJson(req);
  }

  const form = await req.formData();
  const file = form.get("image");
  const rawName = (form.get("name") ?? "").toString().trim();

  const hasFile = file instanceof File;
  const hint = rawName.length > 200 ? rawName.slice(0, 200) : rawName;

  if (!hasFile && !hint) {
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

  try {
    const analysis = await analyzeCoffee(base64, mime, hint);
    return NextResponse.json({ imageUrl, analysis });
  } catch (e) {
    return NextResponse.json(
      { error: "ai_failed", message: e instanceof Error ? e.message : "AI analysis failed", imageUrl },
      { status: 502 },
    );
  }
}

async function handleJson(req: NextRequest) {
  let body: { imageUrl?: unknown; caption?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "missing_input" }, { status: 400 }); }

  const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
  const hintRaw  = typeof body.caption  === "string" ? body.caption.trim()  : "";
  const hint     = hintRaw.length > 200 ? hintRaw.slice(0, 200) : hintRaw;

  if (!imageUrl) {
    return NextResponse.json({ error: "missing_input" }, { status: 400 });
  }

  const r2Base = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
  if (!r2Base || !imageUrl.startsWith(r2Base + "/")) {
    return NextResponse.json({ error: "missing_input" }, { status: 400 });
  }

  let res: Response;
  try { res = await fetch(imageUrl, { redirect: "error" }); }
  catch { return NextResponse.json({ error: "missing_input" }, { status: 400 }); }
  if (!res.ok) return NextResponse.json({ error: "missing_input" }, { status: 400 });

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

  try {
    const analysis = await analyzeCoffee(base64, mime, hint);
    return NextResponse.json({ imageUrl, analysis });
  } catch (e) {
    return NextResponse.json(
      { error: "ai_failed", message: e instanceof Error ? e.message : "AI analysis failed", imageUrl },
      { status: 502 },
    );
  }
}
