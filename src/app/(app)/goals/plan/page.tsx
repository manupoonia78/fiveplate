"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft, ChevronRight, Loader2, Sparkles, Target, Weight, Ruler, Calendar,
  TrendingDown, TrendingUp, Minus, Activity, AlertTriangle, Check, RefreshCw,
  Dumbbell, Heart, Moon, UtensilsCrossed, Soup, Salad, Ban, X,
} from "lucide-react";
import { cn } from "@/lib/utils";

type GoalType = "lose" | "maintain" | "gain" | "recomp";
type Sex = "male" | "female" | "other";
type BodyType = "thin" | "average" | "athletic" | "heavy";
type Activity = "sedentary" | "light" | "moderate" | "active" | "very_active";
type DietPref = "omnivore" | "eggetarian" | "vegetarian" | "vegan" | "pescatarian";
type Training = "none" | "cardio" | "resistance" | "mixed" | "sport";
type Survey = {
  goalType: GoalType | null;
  sex: Sex | null;
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  bodyType: BodyType | null;
  activityLevel: Activity | null;
  targetWeightKg: number | null;
  targetTimeWeeks: number | null;
  isVeg: boolean;

  dietPreference: DietPref | null;
  trainingType: Training | null;
  mealsPerDay: number | null;
  sleepHours: number | null;
  cuisine: string | null;
  healthConditions: string[];
  dislikedFoods: string;
};

type Plan = {
  survey: any;
  baseline: {
    bmr: number; tdee: number;
    calories: number; protein: number; carbs: number; fat: number;
    weeklyKgChange: number; caloriesDelta: number;
    paceLabel: "slow" | "moderate" | "fast" | "aggressive" | "unhealthy";
    referenceWeightKg?: number;
    proteinPerKg?: number;
  };
  narrative: { summary: string; tips: string[]; warnings: string[] };
};

const TOTAL_STEPS = 9;

export default function GoalsPlanPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [survey, setSurvey] = useState<Survey>({
    goalType: null, sex: null, age: null, heightCm: 170, weightKg: 70,
    bodyType: null, activityLevel: null, targetWeightKg: 70, targetTimeWeeks: 12, isVeg: false,
    dietPreference: null, trainingType: null, mealsPerDay: 3, sleepHours: 7,
    cuisine: null, healthConditions: [], dislikedFoods: "",
  });
  const [plan, setPlan] = useState<Plan | null>(null);
  const [edited, setEdited] = useState<{ calories: number; protein: number; carbs: number; fat: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pre-fill from existing profile (if user has done this before).
  useEffect(() => {
    fetch("/api/auth/me").then(r => r.json()).then((d) => {
      if (!d.user) return;
      const u = d.user;
      setSurvey((s) => ({
        ...s,
        goalType: u.goalType ?? null,
        sex: u.sex ?? null,
        age: u.age ?? null,
        heightCm: u.heightCm ?? 170,
        weightKg: u.weightKg ?? 70,
        bodyType: u.bodyType ?? null,
        activityLevel: u.activityLevel ?? null,
        targetWeightKg: u.targetWeightKg ?? u.weightKg ?? 70,
        targetTimeWeeks: u.targetTimeWeeks ?? 12,
        isVeg: u.isVeg ?? false,
      }));
    });
  }, []);

  function next() { setStep((s) => Math.min(TOTAL_STEPS, s + 1)); }
  function prev() {
    if (step === 1) router.back();
    else setStep((s) => s - 1);
  }

  async function generatePlan() {
    setLoading(true); setError(null);
    try {
      // Map dietPreference → isVeg (back-compat).
      const isVeg = survey.dietPreference === "vegetarian" || survey.dietPreference === "vegan" || survey.isVeg;
      const res = await fetch("/api/goals/plan", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...survey, isVeg }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.message || data.error || "Couldn't build plan"); setStep(7); return; }
      setPlan(data);
      setEdited({
        calories: data.baseline.calories,
        protein: data.baseline.protein,
        carbs: data.baseline.carbs,
        fat: data.baseline.fat,
      });
    } catch {
      setError("Network error. Try again.");
      setStep(7);
    } finally { setLoading(false); }
  }

  // When user lands on step 8 (plan), kick off plan generation.
  useEffect(() => {
    if (step === 8 && !plan && !loading) generatePlan();
    // eslint-disable-next-line
  }, [step]);

  async function savePlan() {
    if (!plan || !edited) return;
    setSaving(true); setError(null);
    try {
      const isVeg = survey.dietPreference === "vegetarian" || survey.dietPreference === "vegan" || survey.isVeg;
      const res = await fetch("/api/goals/save", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goalType: survey.goalType, sex: survey.sex, age: survey.age,
          heightCm: survey.heightCm, weightKg: survey.weightKg,
          bodyType: survey.bodyType, activityLevel: survey.activityLevel,
          targetWeightKg: survey.targetWeightKg, targetTimeWeeks: survey.targetTimeWeeks,
          isVeg,
          dailyCalories: edited.calories,
          dailyProteinG: edited.protein,
          dailyCarbsG:   edited.carbs,
          dailyFatG:     edited.fat,
          planSummary: plan.narrative.summary,
          planTips: plan.narrative.tips,
          planWarnings: plan.narrative.warnings,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.message || data.error || "Save failed"); return; }
      // Refetch profile
      const me = await fetch("/api/auth/me").then(r => r.json());
      router.push(`/u/${me.user.username}`);
      router.refresh();
    } finally { setSaving(false); }
  }

  // Validation per step
  const stepValid: Record<number, boolean> = {
    1: !!survey.goalType,
    2: !!survey.sex && !!survey.age && !!survey.heightCm && !!survey.weightKg,
    3: !!survey.bodyType,
    4: !!survey.activityLevel,
    5: !!survey.trainingType && !!survey.mealsPerDay && !!survey.sleepHours,
    6: !!survey.dietPreference, // cuisine + conditions optional
    7: !!survey.targetWeightKg && !!survey.targetTimeWeeks && survey.targetTimeWeeks >= 1,
    8: !!plan,
    9: !!plan,
  };

  return (
    <div className="-mx-4 -mt-4 min-h-screen bg-bg flex flex-col">
      {/* Top bar */}
      <header className="sticky top-0 z-30 bg-bg/85 backdrop-blur-md border-b border-line">
        <div className="px-4 h-14 flex items-center gap-2">
          <button onClick={prev}
            className="w-9 h-9 grid place-items-center rounded-full hover:bg-white -ml-2"
            aria-label="Back">
            <ChevronLeft className="w-5 h-5"/>
          </button>
          <div className="flex-1">
            <Progress current={step} total={TOTAL_STEPS}/>
          </div>
          <span className="text-[11px] text-ink-faint font-semibold tabular-nums">{step}/{TOTAL_STEPS}</span>
        </div>
      </header>

      <main className="flex-1 px-4 py-6 pb-32">
        {step === 1 && <StepGoal survey={survey} setSurvey={setSurvey}/>}
        {step === 2 && <StepBasics survey={survey} setSurvey={setSurvey}/>}
        {step === 3 && <StepBodyType survey={survey} setSurvey={setSurvey}/>}
        {step === 4 && <StepActivity survey={survey} setSurvey={setSurvey}/>}
        {step === 5 && <StepLifestyle survey={survey} setSurvey={setSurvey}/>}
        {step === 6 && <StepFood survey={survey} setSurvey={setSurvey}/>}
        {step === 7 && <StepTarget survey={survey} setSurvey={setSurvey}/>}
        {step === 8 && <StepPlan loading={loading} plan={plan} edited={edited} setEdited={setEdited} regen={generatePlan} error={error}/>}
        {step === 9 && plan && <StepReview plan={plan} edited={edited!}/>}
      </main>

      {/* Sticky CTA */}
      <footer className="fixed bottom-0 inset-x-0 bg-bg border-t border-line z-30">
        <div className="max-w-lg mx-auto px-4 py-3 flex gap-2">
          {step < 8 && (
            <button onClick={next} disabled={!stepValid[step]}
              className="btn-amber flex-1 py-3.5">
              Continue <ChevronRight className="w-4 h-4"/>
            </button>
          )}
          {step === 8 && (
            <button onClick={() => setStep(9)} disabled={!plan}
              className="btn-amber flex-1 py-3.5">
              Looks good <ChevronRight className="w-4 h-4"/>
            </button>
          )}
          {step === 9 && (
            <button onClick={savePlan} disabled={saving}
              className="btn-amber flex-1 py-3.5">
              {saving ? <><Loader2 className="w-4 h-4 animate-spin"/> Saving…</> : <><Check className="w-4 h-4"/> Save my plan</>}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

/* ───────────── Steps ───────────── */

function StepGoal({ survey, setSurvey }: { survey: Survey; setSurvey: (s: Survey) => void }) {
  const opts: { id: GoalType; title: string; subtitle: string; icon: any; color: string; bg: string }[] = [
    { id: "lose", title: "Lose weight", subtitle: "Cut fat while keeping muscle", icon: TrendingDown, color: "#993C1D", bg: "bg-terra-light" },
    { id: "maintain", title: "Maintain", subtitle: "Stay around your current weight", icon: Minus, color: "#1C1C1A", bg: "bg-bg" },
    { id: "gain", title: "Gain weight", subtitle: "Build size and strength", icon: TrendingUp, color: "#0F6E56", bg: "bg-forest-light" },
    { id: "recomp", title: "Recomposition", subtitle: "Lose fat and gain muscle at once", icon: Target, color: "#BA7517", bg: "bg-amber-light" },
  ];
  return (
    <Section title="What's your main goal?" subtitle="We'll tune your daily macros around this.">
      <div className="space-y-2.5">
        {opts.map((o) => {
          const active = survey.goalType === o.id;
          const Icon = o.icon;
          return (
            <button key={o.id} onClick={() => setSurvey({ ...survey, goalType: o.id })}
              className={cn(
                "w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition text-left",
                active ? "border-ink bg-white shadow-soft" : "border-line bg-white hover:border-ink/20"
              )}>
              <div className={`w-12 h-12 rounded-xl grid place-items-center ${o.bg}`} style={{ color: o.color }}>
                <Icon className="w-6 h-6"/>
              </div>
              <div className="flex-1">
                <div className="font-semibold text-base">{o.title}</div>
                <div className="text-sm text-ink-muted">{o.subtitle}</div>
              </div>
              {active && <Check className="w-5 h-5 text-amber"/>}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function StepBasics({ survey, setSurvey }: { survey: Survey; setSurvey: (s: Survey) => void }) {
  return (
    <Section title="A few basics" subtitle="Used only to calculate your calorie needs.">
      <div className="space-y-5">
        <div>
          <Label icon={<Activity className="w-3.5 h-3.5"/>}>Sex (for BMR calc)</Label>
          <div className="grid grid-cols-3 gap-2">
            {(["female", "male", "other"] as Sex[]).map((s) => (
              <button key={s} onClick={() => setSurvey({ ...survey, sex: s })}
                className={cn(
                  "py-3 rounded-xl border-2 font-semibold capitalize text-sm transition",
                  survey.sex === s ? "border-ink bg-white" : "border-line bg-white hover:border-ink/20 text-ink-muted"
                )}>{s}</button>
            ))}
          </div>
        </div>
        <NumberInput
          icon={<Calendar className="w-3.5 h-3.5"/>} label="Age" unit="years" min={13} max={100} step={1}
          value={survey.age} onChange={(v) => setSurvey({ ...survey, age: v })}/>
        <NumberInput
          icon={<Ruler className="w-3.5 h-3.5"/>} label="Height" unit="cm" min={100} max={230} step={1}
          value={survey.heightCm} onChange={(v) => setSurvey({ ...survey, heightCm: v })}/>
        <NumberInput
          icon={<Weight className="w-3.5 h-3.5"/>} label="Current weight" unit="kg" min={30} max={300} step={0.5}
          value={survey.weightKg} onChange={(v) => setSurvey({ ...survey, weightKg: v })}/>
      </div>
    </Section>
  );
}

function StepBodyType({ survey, setSurvey }: { survey: Survey; setSurvey: (s: Survey) => void }) {
  const opts: { id: BodyType; emoji: string; title: string; sub: string }[] = [
    { id: "thin", emoji: "🌱", title: "Thin", sub: "Naturally lean, hard to gain" },
    { id: "average", emoji: "🙂", title: "Average", sub: "Balanced build" },
    { id: "athletic", emoji: "💪", title: "Athletic", sub: "Muscular, low-to-moderate fat" },
    { id: "heavy", emoji: "🫔", title: "Heavier", sub: "Carries extra body fat" },
  ];
  return (
    <Section title="How would you describe your build?" subtitle="No judgement — this just helps fine-tune protein.">
      <div className="grid grid-cols-2 gap-3">
        {opts.map((o) => {
          const active = survey.bodyType === o.id;
          return (
            <button key={o.id} onClick={() => setSurvey({ ...survey, bodyType: o.id })}
              className={cn(
                "flex flex-col items-center text-center p-5 rounded-2xl border-2 transition",
                active ? "border-ink bg-white shadow-soft" : "border-line bg-white hover:border-ink/20"
              )}>
              <div className="text-4xl mb-2">{o.emoji}</div>
              <div className="font-semibold text-sm">{o.title}</div>
              <div className="text-[11px] text-ink-muted mt-0.5 leading-snug">{o.sub}</div>
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function StepActivity({ survey, setSurvey }: { survey: Survey; setSurvey: (s: Survey) => void }) {
  const opts: { id: Activity; title: string; sub: string }[] = [
    { id: "sedentary",   title: "Sedentary",   sub: "Desk job · little or no exercise" },
    { id: "light",       title: "Lightly active", sub: "1-3 light sessions a week" },
    { id: "moderate",    title: "Moderate",    sub: "3-5 sessions a week or active job" },
    { id: "active",      title: "Active",      sub: "6-7 sessions a week" },
    { id: "very_active", title: "Very active", sub: "Twice a day or physical labour" },
  ];
  return (
    <Section title="How active are you?" subtitle="Including walking, sport, and any exercise.">
      <div className="space-y-2.5">
        {opts.map((o) => {
          const active = survey.activityLevel === o.id;
          return (
            <button key={o.id} onClick={() => setSurvey({ ...survey, activityLevel: o.id })}
              className={cn(
                "w-full flex items-center gap-3 p-4 rounded-2xl border-2 transition text-left",
                active ? "border-ink bg-white shadow-soft" : "border-line bg-white hover:border-ink/20"
              )}>
              <Activity className={cn("w-5 h-5", active ? "text-amber" : "text-ink-faint")}/>
              <div className="flex-1">
                <div className="font-semibold text-sm">{o.title}</div>
                <div className="text-xs text-ink-muted">{o.sub}</div>
              </div>
              {active && <Check className="w-5 h-5 text-amber"/>}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function StepLifestyle({ survey, setSurvey }: { survey: Survey; setSurvey: (s: Survey) => void }) {
  const trainOpts: { id: Training; title: string; emoji: string }[] = [
    { id: "none",       title: "Just daily life", emoji: "🚶" },
    { id: "cardio",     title: "Mostly cardio",   emoji: "🏃" },
    { id: "resistance", title: "Mostly lifting",  emoji: "🏋️" },
    { id: "mixed",      title: "Lifting + cardio", emoji: "💥" },
    { id: "sport",      title: "Sport / classes", emoji: "⚽" },
  ];
  return (
    <Section title="Tell us about your routine" subtitle="This is what tailors your tips beyond just numbers.">
      <div className="space-y-5">
        <div>
          <Label icon={<Dumbbell className="w-3.5 h-3.5"/>}>Training style</Label>
          <div className="grid grid-cols-2 gap-2">
            {trainOpts.map((o) => {
              const active = survey.trainingType === o.id;
              return (
                <button key={o.id} onClick={() => setSurvey({ ...survey, trainingType: o.id })}
                  className={cn(
                    "flex items-center gap-2 p-3 rounded-2xl border-2 text-left transition",
                    active ? "border-ink bg-white shadow-soft" : "border-line bg-white hover:border-ink/20"
                  )}>
                  <span className="text-xl">{o.emoji}</span>
                  <span className="font-semibold text-sm">{o.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <Label icon={<UtensilsCrossed className="w-3.5 h-3.5"/>}>Meals per day</Label>
          <div className="bg-white border border-line rounded-2xl p-4">
            <div className="flex items-baseline justify-between mb-2">
              <span className="font-display text-3xl font-bold tabular-nums">{survey.mealsPerDay ?? 3}</span>
              <span className="text-xs text-ink-muted font-semibold uppercase">meals/day</span>
            </div>
            <input
              type="range" min={2} max={6} step={1}
              value={survey.mealsPerDay ?? 3}
              onChange={(e) => setSurvey({ ...survey, mealsPerDay: Number(e.target.value) })}
              className="w-full accent-amber"
            />
            <div className="flex justify-between text-[10px] text-ink-faint mt-1 font-semibold">
              <span>2</span><span>3</span><span>4</span><span>5</span><span>6</span>
            </div>
          </div>
        </div>

        <div>
          <Label icon={<Moon className="w-3.5 h-3.5"/>}>Average sleep</Label>
          <div className="bg-white border border-line rounded-2xl p-4">
            <div className="flex items-baseline justify-between mb-2">
              <span className="font-display text-3xl font-bold tabular-nums">{survey.sleepHours ?? 7}</span>
              <span className="text-xs text-ink-muted font-semibold uppercase">hours/night</span>
            </div>
            <input
              type="range" min={4} max={10} step={0.5}
              value={survey.sleepHours ?? 7}
              onChange={(e) => setSurvey({ ...survey, sleepHours: Number(e.target.value) })}
              className="w-full accent-amber"
            />
            <div className="flex justify-between text-[10px] text-ink-faint mt-1 font-semibold">
              <span>4h</span><span>7h</span><span>10h</span>
            </div>
          </div>
          {survey.sleepHours != null && survey.sleepHours < 6 && (
            <div className="mt-2 text-[11px] text-terra flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0"/>
              <span>Low sleep makes hunger and cravings noticeably harder. We'll factor this in.</span>
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}

function StepFood({ survey, setSurvey }: { survey: Survey; setSurvey: (s: Survey) => void }) {
  const dietOpts: { id: DietPref; title: string; emoji: string; sub?: string }[] = [
    { id: "omnivore",    title: "Omnivore", emoji: "🍗", sub: "I eat everything" },
    { id: "eggetarian",  title: "Egg + veg", emoji: "🥚", sub: "Veg + eggs" },
    { id: "vegetarian",  title: "Vegetarian", emoji: "🥦", sub: "No meat/fish" },
    { id: "vegan",       title: "Vegan", emoji: "🌱", sub: "Plant-only" },
    { id: "pescatarian", title: "Pescatarian", emoji: "🐟", sub: "Veg + fish" },
  ];
  const cuisines = ["Indian", "South-Indian", "Mediterranean", "East-Asian", "Continental", "Mexican", "Middle-Eastern"];
  const conditions: { id: string; label: string; emoji: string }[] = [
    { id: "diabetes",     label: "Diabetes",      emoji: "🩸" },
    { id: "pcos",         label: "PCOS",          emoji: "🌸" },
    { id: "hypertension", label: "Hypertension",  emoji: "❤️" },
    { id: "thyroid",      label: "Thyroid",       emoji: "🦋" },
    { id: "cholesterol",  label: "High cholesterol", emoji: "🫀" },
    { id: "ibs",          label: "IBS / gut",     emoji: "🤢" },
  ];
  function toggleCondition(id: string) {
    const has = survey.healthConditions.includes(id);
    setSurvey({
      ...survey,
      healthConditions: has
        ? survey.healthConditions.filter(c => c !== id)
        : [...survey.healthConditions.filter(c => c !== "none"), id],
    });
  }

  return (
    <Section title="Food preferences" subtitle="The more we know, the more specific your tips get.">
      <div className="space-y-5">
        <div>
          <Label icon={<Salad className="w-3.5 h-3.5"/>}>Diet</Label>
          <div className="grid grid-cols-2 gap-2">
            {dietOpts.map((o) => {
              const active = survey.dietPreference === o.id;
              return (
                <button key={o.id} onClick={() => setSurvey({ ...survey, dietPreference: o.id, isVeg: o.id === "vegetarian" || o.id === "vegan" })}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-2xl border-2 text-left transition",
                    active ? "border-ink bg-white shadow-soft" : "border-line bg-white hover:border-ink/20"
                  )}>
                  <span className="text-2xl">{o.emoji}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm">{o.title}</div>
                    {o.sub && <div className="text-[11px] text-ink-muted">{o.sub}</div>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <Label icon={<Soup className="w-3.5 h-3.5"/>}>Cuisine you eat most (optional)</Label>
          <div className="flex flex-wrap gap-2">
            {cuisines.map((c) => {
              const active = survey.cuisine === c;
              return (
                <button key={c} onClick={() => setSurvey({ ...survey, cuisine: active ? null : c })}
                  className={cn(
                    "px-3.5 py-2 rounded-full border-2 text-sm font-semibold transition",
                    active ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-muted hover:border-ink/30"
                  )}>{c}</button>
              );
            })}
          </div>
        </div>

        <div>
          <Label icon={<Heart className="w-3.5 h-3.5"/>}>Health conditions (tap any that apply)</Label>
          <div className="flex flex-wrap gap-2">
            {conditions.map((c) => {
              const active = survey.healthConditions.includes(c.id);
              return (
                <button key={c.id} onClick={() => toggleCondition(c.id)}
                  className={cn(
                    "px-3 py-2 rounded-full border-2 text-sm font-semibold transition flex items-center gap-1.5",
                    active ? "border-terra bg-terra-light text-terra" : "border-line bg-white text-ink-muted hover:border-ink/30"
                  )}>
                  <span>{c.emoji}</span>{c.label}
                  {active && <X className="w-3 h-3"/>}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <Label icon={<Ban className="w-3.5 h-3.5"/>}>Foods to avoid (allergies, dislikes)</Label>
          <input
            type="text"
            placeholder="e.g. peanuts, mushrooms, lactose"
            value={survey.dislikedFoods}
            onChange={(e) => setSurvey({ ...survey, dislikedFoods: e.target.value.slice(0, 200) })}
            className="w-full bg-white border border-line rounded-2xl px-4 py-3 text-sm outline-none focus:border-ink/30 focus:ring-2 focus:ring-amber/20 transition"
          />
        </div>
      </div>
    </Section>
  );
}

function StepTarget({ survey, setSurvey }: { survey: Survey; setSurvey: (s: Survey) => void }) {
  const wPerWeek = useMemo(() => {
    if (!survey.targetWeightKg || !survey.weightKg || !survey.targetTimeWeeks) return null;
    return (survey.targetWeightKg - survey.weightKg) / survey.targetTimeWeeks;
  }, [survey]);

  const paceLabel = (() => {
    if (wPerWeek == null) return "";
    const a = Math.abs(wPerWeek);
    if (a < 0.05) return "Maintenance";
    if (a <= 0.25) return "Slow & sustainable";
    if (a <= 0.5)  return "Moderate";
    if (a <= 0.85) return "Fast";
    if (a <= 1.2)  return "Aggressive";
    return "Risky";
  })();
  const tooFast = wPerWeek != null && Math.abs(wPerWeek) > 0.85;

  return (
    <Section title="What's your target?" subtitle="Pick a goal weight and a realistic timeframe.">
      <div className="space-y-5">
        <NumberInput icon={<Target className="w-3.5 h-3.5"/>} label="Target weight" unit="kg"
          min={30} max={300} step={0.5}
          value={survey.targetWeightKg}
          onChange={(v) => setSurvey({ ...survey, targetWeightKg: v })}/>

        <div>
          <Label icon={<Calendar className="w-3.5 h-3.5"/>}>Timeframe</Label>
          <div className="bg-white border border-line rounded-2xl p-4">
            <div className="flex items-baseline justify-between mb-2">
              <span className="font-display text-3xl font-bold tabular-nums">{survey.targetTimeWeeks ?? 0}</span>
              <span className="text-xs text-ink-muted font-semibold uppercase">weeks</span>
            </div>
            <input
              type="range"
              min={1} max={52} step={1}
              value={survey.targetTimeWeeks ?? 12}
              onChange={(e) => setSurvey({ ...survey, targetTimeWeeks: Number(e.target.value) })}
              className="w-full accent-amber"
            />
            <div className="flex justify-between text-[10px] text-ink-faint mt-1 font-semibold">
              <span>1w</span><span>13w (3mo)</span><span>26w (6mo)</span><span>52w</span>
            </div>
          </div>
        </div>

        {wPerWeek !== null && (
          <div className={cn(
            "rounded-2xl p-4 border",
            tooFast ? "bg-terra-light border-terra/30 text-terra" : "bg-amber-light border-amber/30 text-amber"
          )}>
            <div className="flex items-center gap-2">
              {tooFast ? <AlertTriangle className="w-4 h-4"/> : <Sparkles className="w-4 h-4"/>}
              <div className="font-semibold text-sm">{paceLabel}</div>
            </div>
            <div className="text-xs mt-1 opacity-90">
              That's about <span className="font-bold">{wPerWeek > 0 ? "+" : ""}{wPerWeek.toFixed(2)} kg/week</span>
              {tooFast && " — consider a longer timeframe for better results."}
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}

function StepPlan({ loading, plan, edited, setEdited, regen, error }: {
  loading: boolean; plan: Plan | null; edited: any; setEdited: any; regen: () => void; error: string | null;
}) {
  if (loading || !plan) {
    return (
      <Section title="Building your plan" subtitle="Crunching numbers + asking AI for advice tailored to you.">
        <div className="bg-white rounded-2xl border border-line p-12 text-center">
          <div className="relative mx-auto w-16 h-16 mb-4">
            <div className="absolute inset-0 rounded-full bg-amber-light"/>
            <Sparkles className="absolute inset-0 m-auto w-8 h-8 text-amber animate-pulse"/>
          </div>
          <div className="text-sm text-ink-muted">Hang tight…</div>
          {error && (
            <div className="mt-4">
              <div className="text-sm text-terra mb-2">{error}</div>
              <button onClick={regen} className="btn-ghost"><RefreshCw className="w-4 h-4"/> Retry</button>
            </div>
          )}
        </div>
      </Section>
    );
  }

  const b = plan.baseline;
  return (
    <Section title="Your plan is ready 🎯" subtitle="Adjust any number you'd like — your call.">
      <div className="bg-white rounded-2xl border border-line shadow-soft p-5 mb-4">
        <div className="text-[10px] uppercase tracking-wider text-ink-faint font-semibold mb-1">AI summary</div>
        <p className="text-sm leading-relaxed">{plan.narrative.summary}</p>
      </div>

      {/* Editable macro cards */}
      <div className="grid grid-cols-2 gap-3 mb-3">
        <EditCard label="Calories" unit="kcal/day" color="#BA7517" bg="bg-amber-light"
          value={edited.calories} onChange={(v) => setEdited({ ...edited, calories: v })}/>
        <EditCard label="Protein" unit="g/day" color="#0F6E56" bg="bg-forest-light"
          value={edited.protein} onChange={(v) => setEdited({ ...edited, protein: v })}/>
        <EditCard label="Carbs" unit="g/day" color="#BA7517" bg="bg-amber-light"
          value={edited.carbs} onChange={(v) => setEdited({ ...edited, carbs: v })}/>
        <EditCard label="Fat" unit="g/day" color="#993C1D" bg="bg-terra-light"
          value={edited.fat} onChange={(v) => setEdited({ ...edited, fat: v })}/>
      </div>

      <div className="bg-white rounded-2xl border border-line p-4 mb-3 text-xs text-ink-muted">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><div className="font-bold text-ink">{b.bmr}</div><div className="text-[10px] uppercase tracking-wider">BMR</div></div>
          <div><div className="font-bold text-ink">{b.tdee}</div><div className="text-[10px] uppercase tracking-wider">TDEE</div></div>
          <div><div className="font-bold text-ink">{b.weeklyKgChange > 0 ? "+" : ""}{b.weeklyKgChange.toFixed(2)}</div><div className="text-[10px] uppercase tracking-wider">kg/week</div></div>
        </div>
        {b.proteinPerKg && b.referenceWeightKg && (
          <div className="text-[10px] text-ink-faint text-center mt-2">
            Protein set at {b.proteinPerKg} g/kg of {b.referenceWeightKg} kg reference weight.
          </div>
        )}
      </div>

      {plan.narrative.tips.length > 0 && (
        <div className="bg-white rounded-2xl border border-line shadow-soft p-4 mb-3">
          <div className="text-[10px] uppercase tracking-wider text-ink-faint font-semibold mb-2">Tips for you</div>
          <ul className="space-y-2">
            {plan.narrative.tips.map((t, i) => (
              <li key={i} className="flex gap-2 text-sm">
                <span className="text-amber font-bold">·</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {plan.narrative.warnings.length > 0 && (
        <div className="bg-terra-light border border-terra/30 rounded-2xl p-4 mb-3">
          <div className="flex items-center gap-2 text-terra font-semibold text-sm mb-1">
            <AlertTriangle className="w-4 h-4"/> Heads up
          </div>
          {plan.narrative.warnings.map((w, i) => (
            <p key={i} className="text-sm text-terra/90">{w}</p>
          ))}
        </div>
      )}

      <button onClick={regen} className="btn-ghost w-full text-sm">
        <RefreshCw className="w-4 h-4"/> Re-generate with AI
      </button>
    </Section>
  );
}

function StepReview({ plan, edited }: { plan: Plan; edited: any }) {
  return (
    <Section title="Save your plan?" subtitle="You can always come back and update goals later.">
      <div className="bg-white rounded-2xl border border-line shadow-soft p-5 mb-3">
        <div className="text-[10px] uppercase tracking-wider text-ink-faint font-semibold mb-2">Daily targets</div>
        <div className="grid grid-cols-4 gap-2 text-center">
          <Tile v={edited.calories} l="kcal" c="#BA7517"/>
          <Tile v={`${edited.protein}g`} l="protein" c="#0F6E56"/>
          <Tile v={`${edited.carbs}g`} l="carbs" c="#BA7517"/>
          <Tile v={`${edited.fat}g`} l="fat" c="#993C1D"/>
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-line shadow-soft p-4 text-sm text-ink-muted">
        <p>{plan.narrative.summary}</p>
      </div>
    </Section>
  );
}

/* ───────────── Bits ───────────── */

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div>
      <h1 className="font-display text-2xl font-bold mb-1">{title}</h1>
      <p className="text-sm text-ink-muted mb-5">{subtitle}</p>
      {children}
    </div>
  );
}

function Progress({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex gap-1 w-full">
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className={cn(
          "flex-1 h-1.5 rounded-full transition",
          i < current ? "bg-amber" : "bg-line"
        )}/>
      ))}
    </div>
  );
}

function Label({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-ink-muted mb-2">
      {icon} {children}
    </div>
  );
}

function NumberInput({ icon, label, unit, value, onChange, min, max, step }: {
  icon: React.ReactNode; label: string; unit: string;
  value: number | null; onChange: (v: number | null) => void;
  min: number; max: number; step: number;
}) {
  const [text, setText] = useState<string>(value != null ? String(value) : "");
  useEffect(() => { setText(value != null ? String(value) : ""); }, [value]);
  return (
    <div>
      <Label icon={icon}>{label}</Label>
      <div className="flex items-center bg-white border border-line rounded-2xl px-4 py-3 gap-2 focus-within:border-ink/30 focus-within:ring-2 focus-within:ring-amber/20 transition">
        <input
          type="text"
          inputMode="decimal"
          value={text}
          placeholder={`${min}–${max}`}
          className="flex-1 outline-none text-2xl font-display font-bold tabular-nums bg-transparent"
          onChange={(e) => {
            const v = e.target.value;
            if (v !== "" && !/^\d*\.?\d*$/.test(v)) return;
            setText(v);
            if (v === "" || v === ".") onChange(null);
            else {
              const n = Number(v);
              if (!Number.isNaN(n) && n >= min && n <= max) onChange(n);
              else onChange(null);
            }
          }}
        />
        <span className="text-sm font-semibold text-ink-faint">{unit}</span>
      </div>
    </div>
  );
}

function EditCard({ label, unit, color, bg, value, onChange }: { label: string; unit: string; color: string; bg: string; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState<string>(String(value));
  useEffect(() => { setText(String(value)); }, [value]);
  return (
    <div className={`${bg} rounded-2xl p-3 text-center`}>
      <div className="text-[10px] uppercase tracking-wider font-semibold opacity-70" style={{ color }}>{label}</div>
      <input
        type="text"
        inputMode="decimal"
        value={text}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const v = e.target.value;
          if (v !== "" && !/^\d*\.?\d*$/.test(v)) return;
          setText(v);
          const n = Number(v);
          if (!Number.isNaN(n)) onChange(n);
        }}
        className="w-full font-display text-2xl font-bold tabular-nums bg-transparent text-center outline-none mt-0.5"
        style={{ color }}
      />
      <div className="text-[10px] text-ink-faint">{unit}</div>
    </div>
  );
}

function Tile({ v, l, c }: { v: any; l: string; c: string }) {
  return (
    <div className="rounded-xl bg-bg py-2.5">
      <div className="font-display text-base font-bold tabular-nums" style={{ color: c }}>{v}</div>
      <div className="text-[9px] uppercase font-semibold tracking-wider text-ink-faint">{l}</div>
    </div>
  );
}
