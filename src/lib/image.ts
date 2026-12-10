// Client-only. Normalises an image File so downstream pipes (canvas-based
// compression, Vertex vision) always see decodable JPEG bytes.
//
// HEIC/HEIF from iPhone Safari happens to work via <canvas> (Safari's decoder),
// but every other browser fails silently at the compression step. Explicitly
// converting HEIC → JPEG here makes uploads consistent across Safari, Chrome,
// Firefox, and Android.

const HEIC_EXT_RE = /\.(heic|heif)$/i;
const HEIC_MIME_RE = /^image\/hei[cf]/i;

export async function normalizeImage(file: File): Promise<File> {
  const looksHeic = HEIC_MIME_RE.test(file.type) || HEIC_EXT_RE.test(file.name);
  if (!looksHeic) return file;

  // heic2any pulls in libheif (~200KB) — dynamic import so non-HEIC uploads
  // don't pay the cost.
  const { default: heic2any } = await import("heic2any");
  const blob = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
  const jpegBlob = Array.isArray(blob) ? blob[0] : blob;
  const newName = file.name.replace(HEIC_EXT_RE, ".jpg") || "photo.jpg";
  return new File([jpegBlob], newName, { type: "image/jpeg" });
}
