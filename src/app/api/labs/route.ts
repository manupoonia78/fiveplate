import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { parseBloodReport } from "@/lib/ai/parseBloodReport";
import { safeRedis } from "@/lib/redis";

// Blood panels are strictly private — every route here is owner-only.

export async function GET() {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const panels = await prisma.bloodPanel.findMany({
    where: { userId: me.id },
    orderBy: { takenAt: "desc" },
    include: { markers: true },
  });
  return NextResponse.json({ panels });
}

const ALLOWED_MIME = new Set([
  "application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic",
]);
const MAX_BYTES = 15 * 1024 * 1024; // lab PDFs run large; photos get compressed client-side

export async function POST(req: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: { fileBase64?: string; mimeType?: string; fileName?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const { fileBase64, mimeType, fileName } = body;
  if (!fileBase64 || !mimeType || !ALLOWED_MIME.has(mimeType)) {
    return NextResponse.json({ error: "unsupported_file" }, { status: 400 });
  }
  // base64 is ~4/3 the raw size.
  if (fileBase64.length > (MAX_BYTES * 4) / 3) {
    return NextResponse.json({ error: "file_too_large" }, { status: 413 });
  }

  let parsed;
  try {
    parsed = await parseBloodReport(fileBase64, mimeType);
  } catch {
    return NextResponse.json({ error: "parse_failed" }, { status: 502 });
  }
  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: 422 });
  }
  if (!parsed.markers.length) {
    return NextResponse.json({ error: "no_markers_found" }, { status: 422 });
  }

  const panel = await prisma.bloodPanel.create({
    data: {
      userId: me.id,
      takenAt: new Date(parsed.taken_at + "T00:00:00Z"),
      labName: parsed.lab_name,
      fileName: fileName?.slice(0, 200) ?? null,
      summary: parsed.summary,
      markers: {
        create: parsed.markers.map((m) => ({
          key: m.key,
          label: m.label.slice(0, 120),
          value: m.value,
          unit: m.unit.slice(0, 40),
          refLow: m.ref_low,
          refHigh: m.ref_high,
          status: m.status,
          note: m.note.slice(0, 500),
        })),
      },
    },
    include: { markers: true },
  });

  // New bloodwork changes today's Body Score and insight — drop their daily
  // caches so the user sees the panel reflected immediately, not tomorrow.
  const day = new Date().toISOString().slice(0, 10);
  await safeRedis((r) => r.del(`body:${me.id}:${day}`, `insight:${me.id}:${day}`), 0);

  return NextResponse.json({ panel }, { status: 201 });
}
