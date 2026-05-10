// Gemini text-embedding-004 wrapper. We use Gemini for embeddings (instead of
// OpenAI text-embedding-3-small) because the analyze pipeline already pays
// for Gemini, and recall on short food names is indistinguishable between the
// two for our purposes. 768 dims keeps the pgvector index ~half the size.
import { GoogleGenerativeAI } from "@google/generative-ai";
import { withRetry } from "@/lib/ai/retry";

// gemini-embedding-001 is the current production model (text-embedding-004
// was removed from v1beta). Default output is 3072d; we explicitly request
// 768 to match the pgvector(768) column.
const MODEL = "gemini-embedding-001";
const DIM = 768;

export type Embedding = number[];

let _client: GoogleGenerativeAI | null = null;
function client(): GoogleGenerativeAI {
  if (_client) return _client;
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not set");
  _client = new GoogleGenerativeAI(key);
  return _client;
}

// The Gemini SDK's TS types lag behind the API — outputDimensionality is a
// real, documented field for gemini-embedding-001 but the @google/generative-ai
// types don't expose it yet. Cast through `any` to send it.
export async function embedOne(text: string): Promise<Embedding> {
  const model = client().getGenerativeModel({ model: MODEL });
  const res = await withRetry(
    () => model.embedContent({
      content: { role: "user", parts: [{ text }] },
      outputDimensionality: DIM,
    } as any),
    { label: "embedOne" },
  );
  return res.embedding.values;
}

// Postgres `vector` literal: '[0.1,0.2,...]'. We hand-format because Prisma's
// raw template tags will JSON.stringify arrays as "{...}" by default which
// pgvector rejects.
export function toVectorLiteral(v: Embedding): string {
  if (v.length !== DIM) throw new Error(`embedding dim mismatch: ${v.length} (expected ${DIM})`);
  return `[${v.join(",")}]`;
}
