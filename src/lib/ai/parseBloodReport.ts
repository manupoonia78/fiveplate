// The labs-parser behind the physician agent: takes an uploaded blood report
// (PDF or photo), returns structured markers with reference ranges and a
// plain-language summary. Mirrors analyzeFood's client + schema pattern.

import { SchemaType } from "@google/generative-ai";
import { getGenerativeModel, hasGenAICredentials } from "./genaiClient";
import { withRetry } from "./retry";

export type ParsedMarker = {
  key: string;        // canonical slug (see CANONICAL_KEYS)
  label: string;      // as printed on the report
  value: number;
  unit: string;
  ref_low: number | null;
  ref_high: number | null;
  status: "low" | "normal" | "high" | "critical";
  note: string;       // one-line plain-language read
};

export type ParsedBloodReport = {
  taken_at: string;          // ISO date of sample collection
  lab_name: string | null;
  summary: string;           // 2–3 sentence physician-agent overview
  markers: ParsedMarker[];
  error?: string;            // set when the file isn't a blood report
};

// Canonical slugs keep trend queries stable across labs that print the same
// marker under different names ("LDL Cholesterol", "LDL-C", "LDL (calc)").
const CANONICAL_KEYS = [
  "total_cholesterol", "ldl", "hdl", "triglycerides", "vldl", "non_hdl",
  "hba1c", "fasting_glucose", "hemoglobin", "hematocrit", "rbc", "wbc",
  "platelets", "vitamin_d", "vitamin_b12", "iron", "ferritin", "tsh",
  "t3", "t4", "creatinine", "urea", "uric_acid", "alt", "ast", "ggt",
  "bilirubin_total", "albumin", "sodium", "potassium", "calcium", "crp",
  "esr", "other",
];

const PROMPT = `You are the labs-parser for a health platform. The attached file is a user-uploaded blood test report (a lab PDF or a photo of one).

Extract every quantitative marker you can read. For each marker:
- "key": the canonical slug from this list (use "other" only when nothing fits): ${CANONICAL_KEYS.join(", ")}
- "label": the marker name exactly as printed
- "value": the numeric result (convert e.g. "5.6 lakh/µL" style notations to plain numbers in the printed unit)
- "unit": the printed unit
- "ref_low"/"ref_high": the reference range printed on the report (null when absent)
- "status": "low" | "normal" | "high" judged against the printed range; use "critical" only for values a physician would flag urgently
- "note": one short plain-language sentence a layperson understands. No alarmism, no diagnosis — describe what the marker measures and where this value sits.

Also return:
- "taken_at": the sample-collection date printed on the report as YYYY-MM-DD (fall back to the report date)
- "lab_name": the laboratory's name, or null
- "summary": 2–3 sentences summarising the panel overall — what looks good, what deserves attention. Plain language, no diagnosis, no treatment advice.

Set "error" to "none" for a readable lab report. If the file is NOT a blood/lab report, set "error" to "not_a_lab_report" and leave "markers" empty. Return strictly the JSON.`;

export async function parseBloodReport(
  fileBase64: string,
  mimeType: string,
): Promise<ParsedBloodReport> {
  if (!hasGenAICredentials()) return mockReport();

  const model = getGenerativeModel({
    model: "gemini-3.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0,
      topP: 0.1,
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          taken_at: { type: SchemaType.STRING },
          lab_name: { type: SchemaType.STRING, nullable: true },
          summary:  { type: SchemaType.STRING },
          markers: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                key:      { type: SchemaType.STRING },
                label:    { type: SchemaType.STRING },
                value:    { type: SchemaType.NUMBER },
                unit:     { type: SchemaType.STRING },
                ref_low:  { type: SchemaType.NUMBER, nullable: true },
                ref_high: { type: SchemaType.NUMBER, nullable: true },
                status:   { type: SchemaType.STRING, enum: ["low", "normal", "high", "critical"] },
                note:     { type: SchemaType.STRING },
              },
              required: ["key", "label", "value", "unit", "status", "note"],
            },
          },
          // Enum keeps this a signal, not free prose; "none" is the happy path.
          error: { type: SchemaType.STRING, enum: ["none", "not_a_lab_report"] },
        },
        // Gemini's schema-guided decoding tends to omit non-required fields
        // entirely — everything meaningful must be listed here.
        required: ["taken_at", "summary", "markers", "error"],
      },
    },
  });

  const result = await withRetry(
    () => model.generateContent([{ inlineData: { data: fileBase64, mimeType } }, PROMPT]),
    { label: "parseBloodReport" },
  );
  const raw = result.response.text().trim()
    .replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/, "");
  const parsed = JSON.parse(raw) as ParsedBloodReport;

  if (parsed.error === "none") parsed.error = undefined;
  if (parsed.error) return parsed;

  // Defensive normalisation — the model occasionally invents slugs.
  parsed.markers = (parsed.markers ?? [])
    .filter((m) => Number.isFinite(m.value))
    .map((m) => ({
      ...m,
      key: CANONICAL_KEYS.includes(m.key) ? m.key : "other",
      ref_low: Number.isFinite(m.ref_low as number) ? m.ref_low : null,
      ref_high: Number.isFinite(m.ref_high as number) ? m.ref_high : null,
    }));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(parsed.taken_at ?? "")) {
    parsed.taken_at = new Date().toISOString().slice(0, 10);
  }
  return parsed;
}

// Local dev without credentials still gets a working flow.
function mockReport(): ParsedBloodReport {
  return {
    taken_at: new Date().toISOString().slice(0, 10),
    lab_name: "Mock Diagnostics (no GEMINI_API_KEY set)",
    summary:
      "Mock panel for local development. Lipids are mildly elevated with LDL above the optimal range; everything else sits comfortably inside reference ranges.",
    markers: [
      { key: "total_cholesterol", label: "Total Cholesterol", value: 212, unit: "mg/dL", ref_low: null, ref_high: 200, status: "high", note: "Slightly above the recommended ceiling; diet and fiber intake move this." },
      { key: "ldl", label: "LDL Cholesterol", value: 138, unit: "mg/dL", ref_low: null, ref_high: 100, status: "high", note: "The 'bad' cholesterol — above optimal; the main lever is saturated fat and fiber." },
      { key: "hdl", label: "HDL Cholesterol", value: 48, unit: "mg/dL", ref_low: 40, ref_high: null, status: "normal", note: "The 'good' cholesterol — adequate; exercise raises it further." },
      { key: "triglycerides", label: "Triglycerides", value: 132, unit: "mg/dL", ref_low: null, ref_high: 150, status: "normal", note: "Within range; sensitive to sugar and alcohol intake." },
      { key: "hba1c", label: "HbA1c", value: 5.4, unit: "%", ref_low: 4, ref_high: 5.6, status: "normal", note: "Three-month average blood sugar — healthy." },
      { key: "hemoglobin", label: "Hemoglobin", value: 14.8, unit: "g/dL", ref_low: 13, ref_high: 17, status: "normal", note: "Oxygen-carrying capacity is solid." },
      { key: "vitamin_d", label: "Vitamin D (25-OH)", value: 22, unit: "ng/mL", ref_low: 30, ref_high: 100, status: "low", note: "Below the sufficiency threshold — common, and worth discussing supplementation with your doctor." },
    ],
  };
}
