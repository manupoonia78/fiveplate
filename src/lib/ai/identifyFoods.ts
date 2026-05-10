import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import { withRetry } from "./retry";

// Portion-only Gemini call. Used when the dish name is already resolved
// (cache hit) — we only need to know how much is on the plate.
export type PortionEstimate = {
  quantity_g: number;
  quantity_description?: string;
  confidence: number;
};

export async function identifyPortion(
  imageBase64: string,
  mimeType: string,
  dishName: string,
  defaultServingG?: number | null,
): Promise<PortionEstimate> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return { quantity_g: defaultServingG ?? 200, quantity_description: "1 serving", confidence: 0.5 };
  }
  const genai = new GoogleGenerativeAI(key);
  const model = genai.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0,
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          quantity_g: { type: SchemaType.NUMBER },
          quantity_description: { type: SchemaType.STRING },
          confidence: { type: SchemaType.NUMBER },
        },
        required: ["quantity_g", "confidence"],
      },
    },
  });

  const prompt = `The user is logging a meal of "${dishName}". Look at the photo and estimate the cooked portion size on the plate IN GRAMS.

Reference portions:
- 1 chapati/roti ≈ 30-40g, 1 paratha ≈ 60-80g, 1 dosa ≈ 100-150g
- 1 katori dal/curry/sabzi ≈ 120-150g, 1 katori curd ≈ 100g
- 1 cup cooked rice ≈ 100-120g, full plate rice ≈ 180-220g
- 1 packet cooked maggi/instant noodles ≈ 200-250g
- 1 latte/iced coffee ≈ 250-350g (mostly milk + ice)
- 1 sandwich half ≈ 100-130g, full burger ≈ 200-250g
- 1 idli ≈ 30-40g, 1 vada ≈ 50-60g${defaultServingG ? `\n- Default for "${dishName}" if hard to tell: ${defaultServingG}g` : ""}

Return ONLY a JSON object: {"quantity_g": number, "quantity_description": "human-readable like 1 bowl / 2 rotis / 1 plate", "confidence": 0.0-1.0}.`;

  const result = await withRetry(
    () => model.generateContent([{ inlineData: { data: imageBase64, mimeType } }, prompt]),
    { label: "identifyPortion" },
  );
  const raw = result.response.text().trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/, "");
  return JSON.parse(raw) as PortionEstimate;
}
