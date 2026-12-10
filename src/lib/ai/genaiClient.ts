// Unified Gemini client. Picks the backend at runtime so the same call
// sites work with either the AI Studio SDK (API key) or Vertex AI
// (service account + regional endpoint).
//
// Flip VERTEX_AI_ENABLED=true to route through Vertex. Everything else —
// retries, prompts, schemas — stays identical.
//
// The Vertex path bypasses @google-cloud/vertexai (deprecated, also
// hardcodes regional URL prefix so `location: "global"` 404s with HTML)
// and hits Vertex REST directly via google-auth-library. The returned
// object mimics the AI Studio SDK's model.generateContent → response.text()
// shape so call sites stay untouched.

import { GoogleGenerativeAI, type ModelParams } from "@google/generative-ai";
import { GoogleAuth } from "google-auth-library";

const USE_VERTEX = process.env.VERTEX_AI_ENABLED === "true";

export function hasGenAICredentials(): boolean {
  if (USE_VERTEX) {
    return !!process.env.GOOGLE_CLOUD_PROJECT && (
      !!process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      !!process.env.GOOGLE_CLOUD_CREDENTIALS_JSON
    );
  }
  return !!process.env.GEMINI_API_KEY;
}

let _studio: GoogleGenerativeAI | null = null;

export function getGenerativeModel(params: ModelParams) {
  if (USE_VERTEX) {
    return makeVertexModel(params) as unknown as ReturnType<GoogleGenerativeAI["getGenerativeModel"]>;
  }
  if (!_studio) _studio = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
  return _studio.getGenerativeModel(params);
}

// ---------- Vertex REST shim ----------

let _auth: GoogleAuth | null = null;
function auth(): GoogleAuth {
  if (_auth) return _auth;
  const scopes = ["https://www.googleapis.com/auth/cloud-platform"];
  // Inline credentials always win when present. Serverless envs never have a
  // valid GOOGLE_APPLICATION_CREDENTIALS file path — that var is only useful
  // locally — so if inline is set we ignore the file-path var entirely.
  const inline = process.env.GOOGLE_CLOUD_CREDENTIALS_JSON;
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

type Part = { text?: string; inlineData?: { data: string; mimeType: string } };
type SdkInput = string | (string | Part)[];

function normaliseParts(input: SdkInput): Part[] {
  if (typeof input === "string") return [{ text: input }];
  return input.map(p => (typeof p === "string" ? { text: p } : p));
}

function makeVertexModel(params: ModelParams) {
  const project = process.env.GOOGLE_CLOUD_PROJECT!;
  const location = process.env.VERTEX_AI_LOCATION || "global";
  const host = location === "global" ? "aiplatform.googleapis.com" : `${location}-aiplatform.googleapis.com`;
  const url = `https://${host}/v1/projects/${project}/locations/${location}/publishers/google/models/${params.model}:generateContent`;
  const generationConfig = vertexifyGenConfig(params.generationConfig);

  return {
    async generateContent(input: SdkInput) {
      const parts = normaliseParts(input);
      const client = await auth().getClient();
      const token = (await client.getAccessToken()).token;
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig,
        }),
      });
      if (!resp.ok) {
        const body = await resp.text();
        throw new Error(`vertex generateContent ${resp.status}: ${body.slice(0, 400)}`);
      }
      const data = await resp.json() as VertexResponse;
      return {
        response: {
          candidates: data.candidates,
          text: () => {
            const t = data.candidates?.[0]?.content?.parts
              ?.map(p => p.text ?? "")
              .join("") ?? "";
            return t;
          },
        },
      };
    },
  };
}

type VertexResponse = {
  candidates?: {
    content?: { role?: string; parts?: { text?: string }[] };
    finishReason?: string;
  }[];
  promptFeedback?: unknown;
};

// Vertex's schema enum uses UPPERCASE values ("STRING", "OBJECT") while
// the AI Studio SchemaType is lowercase. Recursively normalise so each
// call site can keep using SchemaType.* without caring which backend
// it'll hit.
function vertexifyGenConfig(c: any): any {
  if (!c) return c;
  const out = { ...c };
  if (out.responseSchema) out.responseSchema = vertexifySchema(out.responseSchema);
  return out;
}

function vertexifySchema(s: any): any {
  if (!s || typeof s !== "object") return s;
  const out: any = { ...s };
  if (typeof out.type === "string") out.type = out.type.toUpperCase();
  if (out.properties) {
    out.properties = Object.fromEntries(
      Object.entries(out.properties).map(([k, v]) => [k, vertexifySchema(v)]),
    );
  }
  if (out.items) out.items = vertexifySchema(out.items);
  return out;
}
