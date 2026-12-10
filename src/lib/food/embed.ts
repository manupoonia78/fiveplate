// Gemini text embedding wrapper. We use Gemini for embeddings (instead of
// OpenAI text-embedding-3-small) because the analyze pipeline already pays
// for Gemini, and recall on short food names is indistinguishable between the
// two for our purposes. 768 dims keeps the pgvector index ~half the size.
//
// Backend selection mirrors lib/ai/genaiClient: VERTEX_AI_ENABLED=true routes
// through Vertex (one billing surface, regional endpoint), otherwise falls
// back to AI Studio with GEMINI_API_KEY.
import { GoogleGenerativeAI } from "@google/generative-ai";
import { GoogleAuth } from "google-auth-library";
import { withRetry } from "@/lib/ai/retry";

const MODEL = "gemini-embedding-001";
const DIM = 768;
const USE_VERTEX = process.env.VERTEX_AI_ENABLED === "true";

export type Embedding = number[];

export async function embedOne(text: string): Promise<Embedding> {
  return withRetry(
    () => (USE_VERTEX ? embedViaVertex(text) : embedViaStudio(text)),
    { label: "embedOne" },
  );
}

// ---------- AI Studio (legacy fallback) ----------

let _studio: GoogleGenerativeAI | null = null;
function studio(): GoogleGenerativeAI {
  if (_studio) return _studio;
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not set");
  _studio = new GoogleGenerativeAI(key);
  return _studio;
}

async function embedViaStudio(text: string): Promise<Embedding> {
  const model = studio().getGenerativeModel({ model: MODEL });
  // outputDimensionality is documented for gemini-embedding-001 but the SDK
  // types lag — cast through any to send it.
  const res = await model.embedContent({
    content: { role: "user", parts: [{ text }] },
    outputDimensionality: DIM,
  } as any);
  return res.embedding.values;
}

// ---------- Vertex (preferred) ----------

let _auth: GoogleAuth | null = null;
function auth(): GoogleAuth {
  if (_auth) return _auth;
  // Inline credentials always win when present — see genaiClient for rationale.
  const inline = process.env.GOOGLE_CLOUD_CREDENTIALS_JSON;
  const scopes = ["https://www.googleapis.com/auth/cloud-platform"];
  if (inline) {
    const raw = inline.trim().startsWith("{")
      ? inline
      : Buffer.from(inline, "base64").toString("utf8");
    _auth = new GoogleAuth({ scopes, credentials: JSON.parse(raw) });
  } else {
    _auth = new GoogleAuth({ scopes });
  }
  return _auth;
}

async function embedViaVertex(text: string): Promise<Embedding> {
  const project = process.env.GOOGLE_CLOUD_PROJECT;
  if (!project) throw new Error("GOOGLE_CLOUD_PROJECT not set");
  const location = process.env.VERTEX_AI_LOCATION || "global";
  const host = location === "global" ? "aiplatform.googleapis.com" : `${location}-aiplatform.googleapis.com`;
  const url = `https://${host}/v1/projects/${project}/locations/${location}/publishers/google/models/${MODEL}:predict`;

  const client = await auth().getClient();
  const token = (await client.getAccessToken()).token;

  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      instances: [{ content: text }],
      parameters: { outputDimensionality: DIM },
    }),
  });
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`vertex embed ${resp.status}: ${body.slice(0, 300)}`);
  }
  const data = await resp.json() as { predictions?: { embeddings?: { values?: number[] } }[] };
  const values = data.predictions?.[0]?.embeddings?.values;
  if (!values || values.length === 0) {
    throw new Error("vertex embed: empty response");
  }
  return values;
}

// Postgres `vector` literal: '[0.1,0.2,...]'. We hand-format because Prisma's
// raw template tags will JSON.stringify arrays as "{...}" by default which
// pgvector rejects.
export function toVectorLiteral(v: Embedding): string {
  if (v.length !== DIM) throw new Error(`embedding dim mismatch: ${v.length} (expected ${DIM})`);
  return `[${v.join(",")}]`;
}
