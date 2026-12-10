import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { randomBytes } from "crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";

// Mobile clients post their image bytes directly to R2 instead of tunneling
// them through this server. They first POST here with the content-type they
// intend to upload; we hand back a presigned PUT URL plus the eventual
// public URL the client should store on the meal record.

export const runtime = "nodejs";

const Body = z.object({
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/heic"]),
});

function extFor(ct: string) {
  return ct === "image/png" ? "png"
    : ct === "image/webp" ? "webp"
    : ct === "image/heic" ? "heic"
    : "jpg";
}

const requiredR2 = ["R2_ACCOUNT_ID","R2_ACCESS_KEY_ID","R2_SECRET_ACCESS_KEY","R2_BUCKET","R2_PUBLIC_URL"];

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  for (const k of requiredR2) {
    if (!process.env[k]) return NextResponse.json({ error: "r2_not_configured" }, { status: 503 });
  }

  const rl = await rateLimit(`upload-sign:${user.id}`, 60, 60 * 60);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  let body;
  try { body = Body.parse(await req.json()); }
  catch { return NextResponse.json({ error: "validation" }, { status: 400 }); }

  const key = `${Date.now()}-${randomBytes(6).toString("hex")}.${extFor(body.contentType)}`;

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });

  const signed = await getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: key,
      ContentType: body.contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
    { expiresIn: 60 * 5 },
  );

  const base = process.env.R2_PUBLIC_URL!.replace(/\/+$/, "");
  return NextResponse.json({
    uploadUrl: signed,
    publicUrl: `${base}/${key}`,
    key,
    contentType: body.contentType,
    expiresIn: 300,
  });
}
