import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

// Image storage. In production we use Cloudflare R2 (S3-compatible) so
// uploaded photos survive across serverless invocations and get CDN-cached
// at the edge. If R2 env vars aren't set we fall back to local disk —
// useful for `npm run dev` without needing R2 credentials.
//
// Required env for R2:
//   R2_ACCOUNT_ID         — Cloudflare account id
//   R2_ACCESS_KEY_ID      — R2 API token (access key)
//   R2_SECRET_ACCESS_KEY  — R2 API token (secret)
//   R2_BUCKET             — bucket name, e.g. "fiveplate-images"
//   R2_PUBLIC_URL         — publicly served base, e.g.
//                           "https://images.fiveplate.com" (custom domain)
//                           or "https://pub-<hash>.r2.dev" (R2.dev subdomain)

const r2Configured = () =>
  !!process.env.R2_ACCOUNT_ID &&
  !!process.env.R2_ACCESS_KEY_ID &&
  !!process.env.R2_SECRET_ACCESS_KEY &&
  !!process.env.R2_BUCKET &&
  !!process.env.R2_PUBLIC_URL;

let _client: S3Client | null = null;
function client(): S3Client {
  if (_client) return _client;
  _client = new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
  return _client;
}

function contentTypeFor(ext: string): string {
  switch (ext.toLowerCase()) {
    case "png":  return "image/png";
    case "webp": return "image/webp";
    case "gif":  return "image/gif";
    case "heic": return "image/heic";
    case "jpg":
    case "jpeg":
    default:     return "image/jpeg";
  }
}

export async function saveUpload(buffer: Buffer, ext = "jpg"): Promise<string> {
  const cleanExt = ext.replace(/^\./, "").toLowerCase() || "jpg";
  const key = `${Date.now()}-${randomBytes(6).toString("hex")}.${cleanExt}`;

  if (r2Configured()) {
    await client().send(new PutObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: key,
      Body: buffer,
      ContentType: contentTypeFor(cleanExt),
      // Keys are unique-by-name, so each URL is effectively immutable —
      // safe to cache at the edge for a year.
      CacheControl: "public, max-age=31536000, immutable",
    }));
    const base = process.env.R2_PUBLIC_URL!.replace(/\/+$/, "");
    return `${base}/${key}`;
  }

  // Local-dev fallback: write to public/uploads.
  const dir = path.join(process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, key), buffer);
  return `/uploads/${key}`;
}
