"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ImagePlus, Loader2, RefreshCw, Sparkles, X, Coffee } from "lucide-react";
import imageCompression from "browser-image-compression";
import { normalizeImage } from "@/lib/image";

// Coffee-specific log flow. Calls /api/meals/analyze-coffee → /api/meals
// with kind=COFFEE. Macros aren't the headline — caffeine is — and the
// post-analyze step is a "barista quiz" of dropdowns rather than a
// protein/carbs/fat editor.

type Analysis = {
  drink_name: string;
  drink_name_local?: string;
  serving_ml?: number;
  size_label?: string;
  caffeine_mg: number;
  calories_kcal: number;
  sugar_g?: number;
  brew_method_guess?: string;
  milk_type_guess?: string;
  confidence?: "high" | "medium" | "low";
};

const BREW_OPTIONS: { value: string; label: string }[] = [
  { value: "ESPRESSO",            label: "Espresso" },
  { value: "FILTER",              label: "Filter" },
  { value: "POUR_OVER",           label: "Pour-over" },
  { value: "FRENCH_PRESS",        label: "French press" },
  { value: "MOKA",                label: "Moka" },
  { value: "AEROPRESS",           label: "AeroPress" },
  { value: "COLD_BREW",           label: "Cold brew" },
  { value: "INSTANT",             label: "Instant" },
  { value: "TURKISH",             label: "Turkish" },
  { value: "SOUTH_INDIAN_FILTER", label: "South Indian filter" },
  { value: "OTHER",               label: "Other" },
];

const MILK_OPTIONS: { value: string; label: string }[] = [
  { value: "NONE",    label: "None"     },
  { value: "WHOLE",   label: "Whole"    },
  { value: "SKIM",    label: "Skim"     },
  { value: "OAT",     label: "Oat"      },
  { value: "ALMOND",  label: "Almond"   },
  { value: "SOY",     label: "Soy"      },
  { value: "COCONUT", label: "Coconut"  },
  { value: "BUFFALO", label: "Buffalo"  },
  { value: "OTHER",   label: "Other"    },
];

const SIZE_OPTIONS = ["small", "medium", "large", "single", "double"];

const HINTS = [
  "Iced latte", "Cappuccino", "Filter coffee", "Espresso",
  "South Indian filter coffee", "Cold brew", "Flat white", "Mocha",
];

export default function LogCoffeePage() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"snap" | "analyzing" | "confirm">("snap");

  const [hint, setHint] = useState("");
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  const [brewMethod, setBrewMethod] = useState<string>("");
  const [milkType, setMilkType] = useState<string>("");
  const [sizeLabel, setSizeLabel] = useState<string>("");
  const [caption, setCaption] = useState("");

  function clearPhoto() {
    setPickedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  }
  async function selectFile(f: File) {
    if (!f.type.startsWith("image/") && !/\.(heic|heif)$/i.test(f.name)) {
      setError("Pick an image file."); return;
    }
    setError(null);
    try {
      const normalized = await normalizeImage(f);
      setPickedFile(normalized);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(normalized));
    } catch (e: any) {
      setError(e?.message || "Couldn't read that photo.");
    }
  }

  async function startAnalyze() {
    setError(null);
    setStep("analyzing");
    try {
      let file = pickedFile;
      if (file && file.size > 1.4 * 1024 * 1024) {
        file = await imageCompression(file, {
          maxSizeMB: 1.4, maxWidthOrHeight: 2000, useWebWorker: true,
        });
      }
      const form = new FormData();
      if (file) form.append("image", file);
      if (hint.trim()) form.append("name", hint.trim());

      const res = await fetch("/api/meals/analyze-coffee", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Analyzer failed");
        setStep("snap");
        return;
      }
      setImageUrl(data.imageUrl as string | null);
      const a = data.analysis as Analysis;
      setAnalysis(a);
      // Pre-fill the quiz from Gemini guesses so the user only has to
      // correct them rather than fill from blank.
      if (a.brew_method_guess) setBrewMethod(a.brew_method_guess.toUpperCase());
      if (a.milk_type_guess)   setMilkType(a.milk_type_guess.toUpperCase());
      if (a.size_label)        setSizeLabel(a.size_label.toLowerCase());
      setStep("confirm");
    } catch (e: any) {
      setError(e?.message || "Analyzer failed");
      setStep("snap");
    }
  }

  async function save() {
    if (!analysis) return;
    setPosting(true);
    setError(null);
    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "COFFEE",
          imageUrl,
          mealName: analysis.drink_name,
          mealNameLocal: analysis.drink_name_local || null,
          mealType: "DRINK",
          caloriesKcal: analysis.calories_kcal,
          proteinG: 0,
          carbsG: 0,
          fatG: 0,
          sugarG: analysis.sugar_g ?? null,
          caffeineMg: analysis.caffeine_mg,
          servingMl: analysis.serving_ml ?? null,
          sizeLabel: sizeLabel || null,
          brewMethod: brewMethod || null,
          milkType: milkType || null,
          caption: caption.trim() || undefined,
          aiConfidence: analysis.confidence,
          isPublic: true,
          userEdited: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Save failed"); return; }
      router.push("/feed");
      router.refresh();
    } finally {
      setPosting(false);
    }
  }

  // ─── Step 1: snap ───
  if (step === "snap") {
    const canSubmit = !!pickedFile || !!hint.trim();
    return (
      <div>
        <div className="flex items-center gap-2 mb-2">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber to-terra grid place-items-center">
            <Coffee className="w-5 h-5 text-white"/>
          </div>
          <h1 className="font-display text-3xl font-bold">Log a brew</h1>
        </div>
        <p className="text-ink-muted text-sm mb-1">Snap your cup or just name it — we'll guess caffeine + serving.</p>
        <p className="text-xs text-ink-faint mb-5">
          Logging a meal instead? <a href="/log" className="text-pulse font-semibold hover:underline">Switch to meal flow →</a>
        </p>

        <div className="bg-surface rounded-2xl border border-line shadow-soft p-4 space-y-4">
          <div>
            <label className="label">Photo (optional)</label>
            {previewUrl ? (
              <div className="relative">
                <img src={previewUrl} className="w-full aspect-[4/3] object-cover rounded-xl"/>
                <button onClick={clearPhoto}
                  className="absolute top-2 right-2 w-8 h-8 grid place-items-center rounded-full bg-black/60 text-white hover:bg-black/80">
                  <X className="w-4 h-4"/>
                </button>
                <button onClick={() => fileInput.current?.click()}
                  className="absolute bottom-2 right-2 btn-ghost text-xs py-1.5">
                  <RefreshCw className="w-3.5 h-3.5"/> Change
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => fileInput.current?.click()}
                className="w-full aspect-[4/3] rounded-xl border-2 border-dashed border-line bg-bg hover:border-pulse/50 hover:bg-pulse-light/30 transition flex flex-col items-center justify-center gap-2 text-ink-muted">
                <div className="w-14 h-14 rounded-2xl bg-pulse-light text-pulse grid place-items-center">
                  <ImagePlus className="w-7 h-7"/>
                </div>
                <div className="font-semibold text-ink">Snap your cup</div>
                <div className="text-xs text-ink-faint">Photo helps us read serving + roast level</div>
              </button>
            )}
          </div>

          <div>
            <label className="label">Drink name</label>
            <input className="input"
              maxLength={120}
              autoComplete="off"
              placeholder="e.g. Iced latte, filter coffee, mom's chai"
              value={hint}
              onChange={(e) => setHint(e.target.value)}/>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {HINTS.map((s) => (
                <button key={s} type="button" onClick={() => setHint(s)}
                  className="pill hover:bg-pulse-light hover:text-pulse transition cursor-pointer">
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && <div className="mt-3 text-sm text-terra bg-terra-light rounded-xl px-3 py-2 border border-terra/20">{error}</div>}

        <button onClick={startAnalyze} disabled={!canSubmit}
          className="btn-amber w-full py-3 mt-4">
          <Sparkles className="w-4 h-4"/> Read this brew
        </button>

        <input ref={fileInput} type="file" accept="image/*" className="hidden"
          onChange={(e) => e.target.files?.[0] && selectFile(e.target.files[0])}/>
      </div>
    );
  }

  // ─── Step 2: analyzing ───
  if (step === "analyzing") {
    return (
      <div>
        <div className="bg-surface rounded-2xl border border-line shadow-soft overflow-hidden">
          {previewUrl && <img src={previewUrl} className="w-full aspect-[4/3] object-cover"/>}
          <div className="p-8 text-center">
            <div className="inline-flex items-center gap-2 pill-forest mb-3">
              <Loader2 className="w-3.5 h-3.5 animate-spin"/> Reading
            </div>
            <div className="font-display text-xl font-semibold">
              {hint.trim() ? `Measuring caffeine in "${hint.trim()}"…` : "Identifying your brew…"}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─── Step 3: confirm ───
  const a = analysis!;
  const caffeinePct = Math.min(1, a.caffeine_mg / 400);
  return (
    <div>
      <h1 className="font-display text-3xl font-bold mb-1">Confirm your brew</h1>
      <p className="text-ink-muted text-sm mb-4">Lock in the barista answers — they sharpen tomorrow's read.</p>

      <div className="bg-surface rounded-2xl border border-line shadow-soft mb-4 overflow-hidden">
        <div className="relative">
          {previewUrl ? (
            <img src={previewUrl} className="w-full aspect-[4/3] object-cover"/>
          ) : (
            <div className="w-full aspect-[4/3] bg-amber-light/40 grid place-items-center">
              <div className="text-center text-amber px-6">
                <Coffee className="w-8 h-8 mx-auto mb-2"/>
                <div className="font-display font-semibold">No photo logged</div>
                <div className="text-xs text-ink-muted mt-0.5">Estimated from the drink name.</div>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 space-y-4">
          <input
            className="input font-display font-bold text-xl"
            value={a.drink_name}
            onChange={(e) => setAnalysis({ ...a, drink_name: e.target.value })}
          />

          {/* Caffeine hero */}
          <div className="bg-gradient-to-br from-[#2A1A12] to-[#4A2A18] rounded-2xl p-5 text-white relative overflow-hidden">
            <div className="text-[10px] tracking-[0.2em] text-amber-light font-extrabold mb-1">CAFFEINE</div>
            <div className="flex items-end gap-3">
              <input
                type="number"
                className="bg-transparent font-display font-extrabold text-6xl leading-none text-white outline-none w-32"
                value={a.caffeine_mg}
                onChange={(e) => setAnalysis({ ...a, caffeine_mg: Math.max(0, Math.min(500, Number(e.target.value || 0))) })}
              />
              <span className="font-semibold text-amber-light pb-2">mg</span>
            </div>
            <div className="mt-3 h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber to-terra transition-all"
                style={{ width: `${caffeinePct * 100}%` }}
              />
            </div>
            <div className="mt-2 text-xs text-white/60">
              {a.caffeine_mg === 0 && "decaf · zero buzz"}
              {a.caffeine_mg > 0 && a.caffeine_mg < 60   && "a polite nudge"}
              {a.caffeine_mg >= 60 && a.caffeine_mg < 120 && "morning fuel"}
              {a.caffeine_mg >= 120 && a.caffeine_mg < 200 && "second-wind territory"}
              {a.caffeine_mg >= 200 && a.caffeine_mg < 300 && "wide awake"}
              {a.caffeine_mg >= 300 && a.caffeine_mg < 400 && "wired"}
              {a.caffeine_mg >= 400 && "flirting with the FDA"}
            </div>
          </div>

          {/* Serving + calories */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-bg rounded-xl border border-line p-3">
              <div className="text-[10px] tracking-[0.2em] font-extrabold text-ink-faint mb-1">SERVING</div>
              <div className="flex items-end gap-1">
                <input type="number"
                  className="bg-transparent font-display font-bold text-2xl outline-none w-20"
                  value={a.serving_ml ?? 240}
                  onChange={(e) => setAnalysis({ ...a, serving_ml: Math.max(20, Math.min(1000, Number(e.target.value || 0))) })}
                />
                <span className="text-ink-muted pb-1 text-sm">ml</span>
              </div>
            </div>
            <div className="bg-bg rounded-xl border border-line p-3">
              <div className="text-[10px] tracking-[0.2em] font-extrabold text-ink-faint mb-1">CALORIES</div>
              <div className="flex items-end gap-1">
                <input type="number"
                  className="bg-transparent font-display font-bold text-2xl outline-none w-20"
                  value={a.calories_kcal}
                  onChange={(e) => setAnalysis({ ...a, calories_kcal: Math.max(0, Math.min(800, Number(e.target.value || 0))) })}
                />
                <span className="text-ink-muted pb-1 text-sm">kcal</span>
              </div>
            </div>
          </div>

          {/* Barista quiz */}
          <div className="border-t border-line pt-4 space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-amber-light text-amber grid place-items-center">
                <Coffee className="w-3.5 h-3.5"/>
              </div>
              <div className="font-display font-semibold">Barista's questions</div>
            </div>

            <ChipRow label="Brew" value={brewMethod} options={BREW_OPTIONS} onChange={setBrewMethod}/>
            <ChipRow label="Milk" value={milkType}   options={MILK_OPTIONS} onChange={setMilkType}/>

            <div>
              <div className="text-[10px] tracking-[0.16em] text-amber font-extrabold mb-1.5">SIZE</div>
              <div className="flex flex-wrap gap-1.5">
                {SIZE_OPTIONS.map((s) => (
                  <button key={s} type="button"
                    onClick={() => setSizeLabel(sizeLabel === s ? "" : s)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize transition ${
                      sizeLabel === s
                        ? "bg-ink text-bg"
                        : "bg-bg border border-line text-ink-muted hover:border-amber/50"
                    }`}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="label">Caption (optional)</label>
            <input className="input"
              maxLength={300}
              value={caption}
              placeholder="post-lunch fix, working from the corner café…"
              onChange={(e) => setCaption(e.target.value)}/>
          </div>
        </div>
      </div>

      {error && <div className="mb-3 text-sm text-terra bg-terra-light rounded-xl px-3 py-2 border border-terra/20">{error}</div>}

      <div className="flex gap-2">
        <button onClick={() => setStep("snap")} className="btn-ghost flex-1">Back</button>
        <button onClick={save} disabled={posting} className="btn-amber flex-[2] py-3">
          {posting ? <Loader2 className="w-4 h-4 animate-spin"/> : <Sparkles className="w-4 h-4"/>}
          Log this brew
        </button>
      </div>
    </div>
  );
}

function ChipRow({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <div className="text-[10px] tracking-[0.16em] text-amber font-extrabold mb-1.5">{label.toUpperCase()}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o.value} type="button"
            onClick={() => onChange(value === o.value ? "" : o.value)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
              value === o.value
                ? "bg-ink text-bg"
                : "bg-bg border border-line text-ink-muted hover:border-amber/50"
            }`}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
