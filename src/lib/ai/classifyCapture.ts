import { SchemaType } from "@google/generative-ai";
import { getGenerativeModel, hasGenAICredentials } from "./genaiClient";
import { withRetry } from "./retry";

/*
 * Capture classifier — one cheap vision call that decides which analyzer a
 * photo belongs to.
 *
 * Why this exists: the app used to make the *user* declare "plate" or "brew"
 * before the camera even opened. That's the app asking the user to do the
 * one job the app is uniquely good at. Now there is a single shutter, and
 * this decides where the photo goes.
 *
 * Deliberately a separate, tiny call rather than a union schema bolted onto
 * the food analyzer: the food path fans out into several downstream calls
 * (identify → embed → macros) and a coffee photo has no business paying for
 * any of that. ~40 output tokens, flash model, so the added latency is well
 * under the upload it follows.
 */

export type CaptureKind = "food" | "coffee" | "alcohol" | "unknown";

export type CaptureClassification = {
  kind: CaptureKind;
  /** What it thinks it's looking at — passed to the analyzer as a hint. */
  label?: string;
  confidence: "high" | "medium" | "low";
};

const SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    kind: { type: SchemaType.STRING, enum: ["food", "coffee", "alcohol", "unknown"] },
    label: { type: SchemaType.STRING },
    confidence: { type: SchemaType.STRING, enum: ["high", "medium", "low"] },
  },
  required: ["kind", "confidence"],
} as const;

function prompt(hint?: string): string {
  return `Classify what is in this photo into exactly one bucket. You are a router, not a nutritionist — do not estimate any numbers.

BUCKETS
- "coffee": coffee or tea drinks. Espresso, latte, cappuccino, flat white, americano, cold brew, filter/South Indian filter coffee, frappuccino, iced coffee, chai, matcha latte, any hot or iced caffeinated drink. A cup/mug/takeaway cup with a brown or milky drink is coffee unless it's obviously something else.
- "alcohol": alcoholic drinks. Beer (bottle, can, pint, mug), wine (glass or bottle), spirits, whisky/whiskey, vodka, gin, rum, tequila, cocktails (margarita, mojito, old fashioned, negroni), sake, soju, hard seltzer, cider. Pint glasses with a head of foam, stemmed wine glasses, spirit tumblers with ice, and cocktail coupes are the giveaways.
- "food": anything you eat. Plates, bowls, thalis, sandwiches, snacks, desserts, fruit, packaged food. Also non-alcoholic non-coffee drinks like juice, soda, milkshakes, smoothies and lassi — those are analysed on the food path because their macros are the point.
- "unknown": not consumable. A person, a pet, a screenshot, a landscape, a receipt, an empty table.

RULES
1. If both food and a drink are visible, pick the one that dominates the frame. A plate of biryani with a beer beside it is "food"; a pint with a bowl of peanuts behind it is "alcohol".
2. A glass of something amber could be beer, whisky or apple juice — use the glassware. Pint glass or beer bottle → alcohol. Tumbler with large ice cubes → alcohol. Tall glass with a straw and no head → food (juice).
3. Never answer "unknown" just because the photo is dark or blurry. Make your best call and lower the confidence instead. "unknown" is only for things that are genuinely not consumable.
4. label: 3 words max, what you actually see ("iced latte", "draught beer", "chicken biryani"). This becomes the hint for the next stage, so be literal.
${hint ? `\nThe user typed this hint: "${hint}". Weigh it, but trust the photo — people mistype and pick the wrong word all the time.` : ""}

Return ONLY the JSON object.`;
}

export async function classifyCapture(
  base64: string,
  mimeType: string,
  hint?: string,
): Promise<CaptureClassification> {
  // No credentials, or the call fails: fall through to the food analyzer,
  // which is the safest default — it's the only path that handles "a photo of
  // some stuff" gracefully, and it's what every photo went to before this
  // classifier existed.
  if (!hasGenAICredentials()) return { kind: "food", confidence: "low" };

  try {
    const model = getGenerativeModel({
      model: "gemini-3.5-flash",
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0,
        responseSchema: SCHEMA as any,
      },
    });
    const result = await withRetry(
      () => model.generateContent([
        prompt(hint),
        { inlineData: { data: base64, mimeType } },
      ]),
      // One retry only — this call sits between the upload and the real
      // analyzer, so a long backoff here is felt as "the app hung".
      { label: "classifyCapture", retries: 1 },
    );
    const raw = result.response.text().trim()
      .replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/, "");
    const parsed = JSON.parse(raw) as CaptureClassification;
    const kind: CaptureKind =
      parsed.kind === "coffee" || parsed.kind === "alcohol" || parsed.kind === "unknown"
        ? parsed.kind
        : "food";
    return {
      kind,
      label: parsed.label ? String(parsed.label).slice(0, 60) : undefined,
      confidence:
        parsed.confidence === "high" || parsed.confidence === "low"
          ? parsed.confidence
          : "medium",
    };
  } catch (e) {
    console.error("[classifyCapture]", e instanceof Error ? e.message : e);
    return { kind: "food", confidence: "low" };
  }
}
