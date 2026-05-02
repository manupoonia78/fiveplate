"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import imageCompression from "browser-image-compression";
import { Select } from "@/components/Select";

type Analysis = {
  meal_name: string;
  meal_name_local?: string;
  cuisine?: string;
  serving_size_g?: number;
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g?: number;
  sugar_g?: number;
  sodium_mg?: number;
  is_vegetarian?: boolean;
  main_ingredients?: string[];
  confidence?: string;
};

type ActiveCompetition = { id: string; title: string; type: string };

const SUGGESTIONS = [
  "Chicken Biryani", "Masala Dosa", "Idli Sambar", "Butter Chicken",
  "Paneer Tikka", "Dal Makhani", "Rajma Chawal", "Aloo Paratha",
  "Margherita Pizza", "Caesar Salad", "Cheeseburger", "Spaghetti Carbonara",
  "Avocado Toast", "Greek Yogurt Bowl", "Chicken Caesar Wrap",
];

export default function LogMealPage() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"snap" | "analyzing" | "confirm">("snap");

  // Step 1 inputs
  const [dishName, setDishName] = useState("");
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // After analyze
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [mealType, setMealType] = useState<string>("");
  const [competitionId, setCompetitionId] = useState<string>("");
  const [comps, setComps] = useState<ActiveCompetition[]>([]);

  useEffect(() => {
    fetch("/api/competitions?status=ACTIVE").then(r => r.json()).then((d) => {
      setComps((d.competitions || []).filter((c: any) => c.joined));
    }).catch(() => {});
  }, []);

  async function selectFile(file: File) {
    setError(null);
    try {
      const compressed = await imageCompression(file, { maxSizeMB: 1.2, maxWidthOrHeight: 1600, useWebWorker: true });
      setPickedFile(compressed as unknown as File);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(compressed));
    } catch (e: any) {
      setError(e?.message || "Couldn't read that photo.");
    }
  }

  function clearPhoto() {
    setPickedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  }

  async function startAnalyze() {
    if (!pickedFile) return;
    setError(null);
    setStep("analyzing");
    try {
      const fd = new FormData();
      fd.append("image", pickedFile);
      if (dishName.trim()) fd.append("name", dishName.trim());
      const res = await fetch("/api/meals/analyze", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error === "not_food" ? "We couldn't recognise food in that photo."
          : data.error === "daily_limit_reached" ? "Daily analyse limit hit (20). Try tomorrow."
          : data.error === "ai_failed" ? "AI couldn't analyze this photo right now. Try again in a moment."
          : "Analysis failed. Try again.");
        setStep("snap");
        return;
      }
      setImageUrl(data.imageUrl);
      setAnalysis(data.analysis);
      setStep("confirm");
    } catch (e: any) {
      setError(e?.message || "Something went wrong");
      setStep("snap");
    }
  }

  async function post() {
    if (!analysis || !imageUrl) return;
    setPosting(true); setError(null);
    try {
      const res = await fetch("/api/meals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrl,
          caption: caption || undefined,
          location: location || undefined,
          mealType: mealType || undefined,
          competitionId: competitionId || null,
          mealName: analysis.meal_name,
          mealNameLocal: analysis.meal_name_local,
          cuisine: analysis.cuisine,
          servingSizeG: analysis.serving_size_g,
          caloriesKcal: analysis.calories_kcal,
          proteinG: analysis.protein_g,
          carbsG: analysis.carbs_g,
          fatG: analysis.fat_g,
          fiberG: analysis.fiber_g,
          sugarG: analysis.sugar_g,
          sodiumMg: analysis.sodium_mg,
          isVegetarian: analysis.is_vegetarian,
          mainIngredients: analysis.main_ingredients ?? [],
          aiConfidence: analysis.confidence,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed to post"); return; }
      router.push("/feed"); router.refresh();
    } finally { setPosting(false); }
  }

  function reset() {
    setStep("snap");
    setAnalysis(null); setImageUrl(null);
    clearPhoto();
    setDishName("");
  }

  // ───── Step 1: snap + name ─────
  if (step === "snap") {
    const canSubmit = !!pickedFile;
    return (
      <div>
        <StepIndicator current={1}/>
        <h1 className="font-display text-3xl font-bold mb-1">Log a meal</h1>
        <p className="text-ink-muted text-sm mb-5">Snap a photo — AI handles the macros. A dish name is optional but helps.</p>

        <div className="bg-white rounded-2xl border border-line shadow-soft p-4 space-y-4">
          {/* Photo */}
          <div>
            <label className="label">Photo <span className="text-terra normal-case">*</span></label>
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
                className="w-full aspect-[4/3] rounded-xl border-2 border-dashed border-line bg-bg hover:border-amber/50 hover:bg-amber-light/30 transition flex flex-col items-center justify-center gap-2 text-ink-muted">
                <div className="w-14 h-14 rounded-2xl bg-amber-light text-amber grid place-items-center">
                  <Camera className="w-7 h-7"/>
                </div>
                <div className="font-semibold text-ink">Take or choose a photo</div>
                <div className="text-xs text-ink-faint">JPEG / PNG · auto-compressed</div>
              </button>
            )}
          </div>

          {/* Dish name (optional) */}
          <div>
            <label className="label">What's the dish? <span className="text-ink-faint normal-case font-normal">(optional)</span></label>
            <input className="input"
              maxLength={200}
              autoComplete="off"
              placeholder="e.g. Chicken Biryani, गोभी की सब्जी, mom's aloo paratha"
              value={dishName}
              onChange={(e) => setDishName(e.target.value)}/>
            <p className="text-[11px] text-ink-faint mt-1.5">
              Hindi, English, or any extra context all work — the photo is the source of truth.
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {SUGGESTIONS.slice(0, 6).map((s) => (
                <button key={s} type="button" onClick={() => setDishName(s)}
                  className="pill hover:bg-amber-light hover:text-amber transition cursor-pointer">
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && <div className="mt-3 text-sm text-terra bg-terra-light rounded-xl px-3 py-2 border border-terra/20">{error}</div>}

        <button onClick={startAnalyze} disabled={!canSubmit}
          className="btn-amber w-full py-3 mt-4">
          <Sparkles className="w-4 h-4"/> Analyze with AI
        </button>

        <input ref={fileInput} type="file" accept="image/*" capture="environment" className="hidden"
          onChange={(e) => e.target.files?.[0] && selectFile(e.target.files[0])}/>
      </div>
    );
  }

  // ───── Step 2: analyzing ─────
  if (step === "analyzing") {
    return (
      <div>
        <StepIndicator current={2}/>
        <div className="bg-white rounded-2xl border border-line shadow-soft overflow-hidden">
          {previewUrl && <img src={previewUrl} className="w-full aspect-[4/3] object-cover"/>}
          <div className="p-8 text-center">
            <div className="inline-flex items-center gap-2 pill-forest mb-3">
              <Loader2 className="w-3.5 h-3.5 animate-spin"/> Analyzing
            </div>
            <div className="font-display text-xl font-semibold">{dishName.trim() ? `Estimating macros for "${dishName.trim()}"…` : "Identifying your meal…"}</div>
            <p className="text-sm text-ink-muted mt-1">Powered by Gemini 2.5 Flash</p>
          </div>
        </div>
      </div>
    );
  }

  // ───── Step 3: confirm ─────
  return (
    <div>
      <StepIndicator current={3}/>
      <h1 className="font-display text-3xl font-bold mb-1">Confirm details</h1>
      <p className="text-ink-muted text-sm mb-4">Edit anything that looks off, then post.</p>

      <div className="bg-white rounded-2xl border border-line shadow-soft overflow-hidden mb-4">
        {previewUrl && <img src={previewUrl} className="w-full aspect-[4/3] object-cover"/>}
        <div className="p-4 space-y-4">
          <div>
            <label className="label">Meal name</label>
            <input className="input font-semibold" value={analysis?.meal_name || ""}
              onChange={(e) => setAnalysis({ ...analysis!, meal_name: e.target.value })}/>
            {analysis?.confidence && (
              <div className="mt-1.5">
                <span className="pill-forest text-[10px]">AI confidence · {analysis.confidence}</span>
              </div>
            )}
          </div>

          <div>
            <label className="label">Macros</label>
            <div className="grid grid-cols-4 gap-2">
              <NumField label="Cal"     v={analysis?.calories_kcal} c="#BA7517" onChange={(v) => setAnalysis({ ...analysis!, calories_kcal: v })}/>
              <NumField label="Protein" v={analysis?.protein_g}     c="#0F6E56" onChange={(v) => setAnalysis({ ...analysis!, protein_g: v })}/>
              <NumField label="Carbs"   v={analysis?.carbs_g}       c="#BA7517" onChange={(v) => setAnalysis({ ...analysis!, carbs_g: v })}/>
              <NumField label="Fat"     v={analysis?.fat_g}         c="#993C1D" onChange={(v) => setAnalysis({ ...analysis!, fat_g: v })}/>
            </div>
          </div>

          <div>
            <label className="label">Caption</label>
            <textarea className="input" rows={2} maxLength={300} placeholder="Say something..." value={caption}
              onChange={(e) => setCaption(e.target.value)}/>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Meal type</label>
              <Select
                value={mealType}
                onChange={setMealType}
                placeholder="Choose"
                options={[
                  { value: "", label: "—" },
                  { value: "BREAKFAST", label: "Breakfast" },
                  { value: "LUNCH", label: "Lunch" },
                  { value: "DINNER", label: "Dinner" },
                  { value: "SNACK", label: "Snack" },
                  { value: "DRINK", label: "Drink" },
                  { value: "DESSERT", label: "Dessert" },
                ]}
              />
            </div>
            <div>
              <label className="label">Location</label>
              <input className="input" maxLength={100} placeholder="Home / restaurant" value={location}
                onChange={(e) => setLocation(e.target.value)}/>
            </div>
          </div>

          {comps.length > 0 && (
            <div>
              <label className="label">Tag a competition</label>
              <Select
                value={competitionId}
                onChange={setCompetitionId}
                placeholder="No competition"
                options={[
                  { value: "", label: "No competition" },
                  ...comps.map((c) => ({ value: c.id, label: c.title, hint: c.type })),
                ]}
              />
            </div>
          )}
        </div>
      </div>

      {error && <div className="text-sm text-terra bg-terra-light rounded-xl px-3 py-2 border border-terra/20 mb-3">{error}</div>}

      <div className="flex gap-2">
        <button onClick={reset} className="btn-ghost">
          <RefreshCw className="w-4 h-4"/> Restart
        </button>
        <button onClick={post} disabled={posting} className="btn-amber flex-1">
          {posting ? <><Loader2 className="w-4 h-4 animate-spin"/> Posting…</> : <><Sparkles className="w-4 h-4"/> Post meal</>}
        </button>
      </div>
    </div>
  );
}

function StepIndicator({ current }: { current: 1 | 2 | 3 }) {
  const steps = [
    { n: 1, label: "Snap" },
    { n: 2, label: "Analyze" },
    { n: 3, label: "Post" },
  ];
  return (
    <div className="flex items-center gap-2 mb-5">
      {steps.map((s, i) => {
        const isDone = current > s.n;
        const isActive = current === s.n;
        return (
          <div key={s.n} className="flex items-center flex-1">
            <div className={`flex items-center gap-2 ${i > 0 ? "" : ""}`}>
              <div className={`w-7 h-7 rounded-full grid place-items-center text-xs font-bold transition ${
                isDone ? "bg-forest text-white" : isActive ? "bg-amber text-white" : "bg-bg text-ink-faint"
              }`}>
                {isDone ? "✓" : s.n}
              </div>
              <span className={`text-xs font-semibold ${isActive ? "text-ink" : "text-ink-faint"}`}>
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={`flex-1 h-[2px] mx-2 rounded ${current > s.n ? "bg-forest" : "bg-line"}`}/>
            )}
          </div>
        );
      })}
    </div>
  );
}

function NumField({ label, v, c, onChange }: { label: string; v?: number; c: string; onChange: (v: number) => void }) {
  // Track the raw text locally so users can fully clear the field instead of
  // fighting a stuck "0". We only sync the numeric value upward when the text parses.
  const [text, setText] = useState<string>(v != null ? String(v) : "");

  // If the parent value changes (e.g. fresh AI analysis), reflect it.
  useEffect(() => {
    setText(v != null ? String(v) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);

  return (
    <label className="block">
      <div className="text-[10px] text-ink-faint text-center uppercase font-semibold mb-1">{label}</div>
      <input
        type="text"
        inputMode="decimal"
        className="w-full px-2 py-2 rounded-xl border border-line bg-bg text-center font-bold text-base outline-none focus:border-ink/30 focus:ring-2 focus:ring-amber/20"
        style={{ color: c }}
        value={text}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const next = e.target.value;
          // Allow only digits + a single dot.
          if (next !== "" && !/^\d*\.?\d*$/.test(next)) return;
          setText(next);
          if (next === "" || next === ".") onChange(0);
          else {
            const n = Number(next);
            if (!Number.isNaN(n)) onChange(n);
          }
        }}
        onBlur={() => {
          // Normalize on blur so we don't leave the field with "" or "1.".
          if (text === "" || text === ".") { setText("0"); onChange(0); }
          else if (text.endsWith(".")) setText(text.slice(0, -1));
        }}
      />
    </label>
  );
}
