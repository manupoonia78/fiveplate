"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft, ChevronRight, Loader2, Sparkles, Target, Weight, Ruler, Calendar,
  TrendingDown, TrendingUp, Minus, Activity, AlertTriangle, Check, RefreshCw,
  Dumbbell, Heart, Moon, UtensilsCrossed, Soup, Salad, Ban, X, Plus,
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

// Tiny tactile feedback on selection — no-ops on desktop.
function buzz() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try { navigator.vibrate(8); } catch {}
  }
}

export default function GoalsPlanPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [dir, setDir] = useState<1 | -1>(1); // drives slide direction of step transitions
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
  const autoAdvanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(() => () => { if (autoAdvanceTimer.current) clearTimeout(autoAdvanceTimer.current); }, []);

  function next() { setDir(1); setStep((s) => Math.min(TOTAL_STEPS, s + 1)); }
  function prev() {
    if (autoAdvanceTimer.current) clearTimeout(autoAdvanceTimer.current);
    if (step === 1) router.back();
    else { setDir(-1); setStep((s) => s - 1); }
  }

  // Single-choice steps advance on their own — tap, feel the pop, glide on.
  function pickAndGo<K extends keyof Survey>(key: K, value: Survey[K]) {
    buzz();
    setSurvey((s) => ({ ...s, [key]: value }));
    if (autoAdvanceTimer.current) clearTimeout(autoAdvanceTimer.current);
    autoAdvanceTimer.current = setTimeout(() => next(), 420);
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
        <div className="px-4 h-14 flex items-center gap-3">
          <button onClick={prev}
            className="w-9 h-9 grid place-items-center rounded-full hover:bg-surface -ml-2 transition active:scale-90"
            aria-label="Back">
            <ChevronLeft className="w-5 h-5"/>
          </button>
          <div className="flex-1">
            <FluidProgress current={step} total={TOTAL_STEPS}/>
          </div>
          <span className="text-[11px] text-ink-faint font-semibold tabular-nums">{step}/{TOTAL_STEPS}</span>
        </div>
      </header>

      <main className="flex-1 px-4 py-6 pb-32 overflow-x-hidden">
        {/* key={step} remounts the wrapper so every step glides in */}
        <div key={step} className={dir === 1 ? "step-enter" : "step-enter-back"}>
          {step === 1 && <StepGoal survey={survey} pick={pickAndGo}/>}
          {step === 2 && <StepBasics survey={survey} setSurvey={setSurvey}/>}
          {step === 3 && <StepBodyType survey={survey} pick={pickAndGo}/>}
          {step === 4 && <StepActivity survey={survey} pick={pickAndGo}/>}
          {step === 5 && <StepLifestyle survey={survey} setSurvey={setSurvey}/>}
          {step === 6 && <StepFood survey={survey} setSurvey={setSurvey}/>}
          {step === 7 && <StepTarget survey={survey} setSurvey={setSurvey}/>}
          {step === 8 && <StepPlan loading={loading} plan={plan} edited={edited} setEdited={setEdited} regen={generatePlan} error={error}/>}
          {step === 9 && plan && <StepReview plan={plan} edited={edited!}/>}
        </div>
      </main>

      {/* Sticky CTA */}
      <footer className="fixed bottom-0 inset-x-0 bg-bg/90 backdrop-blur-md border-t border-line z-30">
        <div className="max-w-lg mx-auto px-4 py-3 flex gap-2">
          {step < 8 && (
            <button onClick={next} disabled={!stepValid[step]}
              className="btn-amber flex-1 py-3.5 transition-all active:scale-[0.98] disabled:saturate-50">
              Continue <ChevronRight className="w-4 h-4"/>
            </button>
          )}
          {step === 8 && (
            <button onClick={() => { setDir(1); setStep(9); }} disabled={!plan}
              className="btn-amber flex-1 py-3.5 transition-all active:scale-[0.98]">
              Looks good <ChevronRight className="w-4 h-4"/>
            </button>
          )}
          {step === 9 && (
            <button onClick={savePlan} disabled={saving}
              className="btn-amber flex-1 py-3.5 transition-all active:scale-[0.98]">
              {saving ? <><Loader2 className="w-4 h-4 animate-spin"/> Saving…</> : <><Check className="w-4 h-4"/> Save my plan</>}
            </button>
          )}
        </div>
      </footer>

      {/* Motion vocabulary for the flow — CSS only, zero deps. */}
      <style jsx global>{`
        @keyframes planStepIn {
          from { opacity: 0; transform: translateX(28px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes planStepInBack {
          from { opacity: 0; transform: translateX(-28px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes planRise {
          from { opacity: 0; transform: translateY(14px) scale(0.985); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes planPop {
          0%   { transform: scale(1); }
          45%  { transform: scale(0.965); }
          100% { transform: scale(1); }
        }
        @keyframes planCheckIn {
          from { opacity: 0; transform: scale(0.4) rotate(-12deg); }
          to   { opacity: 1; transform: scale(1) rotate(0deg); }
        }
        @keyframes planGlowSweep {
          from { transform: translateX(-100%); }
          to   { transform: translateX(240%); }
        }
        @keyframes planOrbit {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
        @keyframes planPhaseIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .step-enter      { animation: planStepIn 320ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        .step-enter-back { animation: planStepInBack 320ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        .rise            { animation: planRise 420ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        .opt-selected    { animation: planPop 260ms ease-out; }
        .check-in        { animation: planCheckIn 260ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
        .phase-in        { animation: planPhaseIn 300ms ease-out both; }

        /* Chunky, fluid range sliders */
        input[type="range"].fluid-range {
          -webkit-appearance: none;
          appearance: none;
          height: 10px;
          border-radius: 999px;
          background: rgb(var(--ink) / 0.08);
          outline: none;
        }
        input[type="range"].fluid-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 28px; height: 28px;
          border-radius: 999px;
          background: #fff;
          border: 3px solid rgb(var(--amber));
          box-shadow: 0 2px 10px rgb(var(--amber) / 0.45);
          cursor: pointer;
          transition: transform 120ms ease, box-shadow 120ms ease;
        }
        input[type="range"].fluid-range:active::-webkit-slider-thumb {
          transform: scale(1.25);
          box-shadow: 0 3px 16px rgb(var(--amber) / 0.6);
        }
        input[type="range"].fluid-range::-moz-range-thumb {
          width: 28px; height: 28px;
          border-radius: 999px;
          background: #fff;
          border: 3px solid rgb(var(--amber));
          box-shadow: 0 2px 10px rgb(var(--amber) / 0.45);
          cursor: pointer;
          transition: transform 120ms ease;
        }
        input[type="range"].fluid-range:active::-moz-range-thumb { transform: scale(1.25); }
      `}</style>
    </div>
  );
}

/* ───────────── Steps ───────────── */

type PickFn = <K extends keyof Survey>(key: K, value: Survey[K]) => void;

function StepGoal({ survey, pick }: { survey: Survey; pick: PickFn }) {
  const opts: { id: GoalType; title: string; subtitle: string; icon: any; color: string; bg: string }[] = [
    { id: "lose", title: "Lose weight", subtitle: "Cut fat while keeping muscle", icon: TrendingDown, color: "rgb(var(--terra))", bg: "bg-terra-light" },
    { id: "maintain", title: "Maintain", subtitle: "Stay around your current weight", icon: Minus, color: "rgb(var(--ink))", bg: "bg-bg" },
    { id: "gain", title: "Gain weight", subtitle: "Build size and strength", icon: TrendingUp, color: "rgb(var(--forest))", bg: "bg-forest-light" },
    { id: "recomp", title: "Recomposition", subtitle: "Lose fat and gain muscle at once", icon: Target, color: "rgb(var(--amber))", bg: "bg-amber-light" },
  ];
  return (
    <Section title="What's your main goal?" subtitle="We'll tune your daily macros around this.">
      <div className="space-y-2.5">
        {opts.map((o, i) => {
          const active = survey.goalType === o.id;
          const Icon = o.icon;
          return (
            <button key={o.id} onClick={() => pick("goalType", o.id)}
              style={{ animationDelay: `${i * 60}ms` }}
              className={cn(
                "rise w-full flex items-center gap-4 p-4 rounded-2xl border-2 text-left transition-all duration-200",
                active
                  ? "opt-selected border-amber bg-amber-light/40 shadow-lift ring-2 ring-amber/25"
                  : "border-line bg-surface hover:border-ink/20 hover:-translate-y-0.5 hover:shadow-soft active:scale-[0.98]"
              )}>
              <div className={cn("w-12 h-12 rounded-xl grid place-items-center transition-transform duration-200", o.bg, active && "scale-110")}
                style={{ color: o.color }}>
                <Icon className="w-6 h-6"/>
              </div>
              <div className="flex-1">
                <div className="font-semibold text-base">{o.title}</div>
                <div className="text-sm text-ink-muted">{o.subtitle}</div>
              </div>
              {active && (
                <span className="check-in w-7 h-7 rounded-full bg-amber grid place-items-center shrink-0">
                  <Check className="w-4 h-4 text-white"/>
                </span>
              )}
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
        <div className="rise">
          <Label icon={<Activity className="w-3.5 h-3.5"/>}>Sex (for BMR calc)</Label>
          <div className="grid grid-cols-3 gap-2">
            {(["female", "male", "other"] as Sex[]).map((s) => (
              <button key={s} onClick={() => { buzz(); setSurvey({ ...survey, sex: s }); }}
                className={cn(
                  "py-3 rounded-xl border-2 font-semibold capitalize text-sm transition-all duration-200 active:scale-95",
                  survey.sex === s
                    ? "opt-selected border-amber bg-amber-light/40 text-ink shadow-soft"
                    : "border-line bg-surface hover:border-ink/20 text-ink-muted"
                )}>{s}</button>
            ))}
          </div>
        </div>
        <div className="rise" style={{ animationDelay: "60ms" }}>
          <StepperInput
            icon={<Calendar className="w-3.5 h-3.5"/>} label="Age" unit="years" min={13} max={100} step={1}
            value={survey.age} onChange={(v) => setSurvey({ ...survey, age: v })}/>
        </div>
        <div className="rise" style={{ animationDelay: "120ms" }}>
          <StepperInput
            icon={<Ruler className="w-3.5 h-3.5"/>} label="Height" unit="cm" min={100} max={230} step={1}
            value={survey.heightCm} onChange={(v) => setSurvey({ ...survey, heightCm: v })}/>
        </div>
        <div className="rise" style={{ animationDelay: "180ms" }}>
          <StepperInput
            icon={<Weight className="w-3.5 h-3.5"/>} label="Current weight" unit="kg" min={30} max={300} step={0.5}
            value={survey.weightKg} onChange={(v) => setSurvey({ ...survey, weightKg: v })}/>
        </div>
      </div>
    </Section>
  );
}

function StepBodyType({ survey, pick }: { survey: Survey; pick: PickFn }) {
  const opts: { id: BodyType; emoji: string; title: string; sub: string }[] = [
    { id: "thin", emoji: "🌱", title: "Thin", sub: "Naturally lean, hard to gain" },
    { id: "average", emoji: "🙂", title: "Average", sub: "Balanced build" },
    { id: "athletic", emoji: "💪", title: "Athletic", sub: "Muscular, low-to-moderate fat" },
    { id: "heavy", emoji: "🫔", title: "Heavier", sub: "Carries extra body fat" },
  ];
  return (
    <Section title="How would you describe your build?" subtitle="No judgement — this just helps fine-tune protein.">
      <div className="grid grid-cols-2 gap-3">
        {opts.map((o, i) => {
          const active = survey.bodyType === o.id;
          return (
            <button key={o.id} onClick={() => pick("bodyType", o.id)}
              style={{ animationDelay: `${i * 60}ms` }}
              className={cn(
                "rise relative flex flex-col items-center text-center p-5 rounded-2xl border-2 transition-all duration-200",
                active
                  ? "opt-selected border-amber bg-amber-light/40 shadow-lift ring-2 ring-amber/25"
                  : "border-line bg-surface hover:border-ink/20 hover:-translate-y-0.5 hover:shadow-soft active:scale-[0.97]"
              )}>
              <div className={cn("text-4xl mb-2 transition-transform duration-200", active && "scale-125")}>{o.emoji}</div>
              <div className="font-semibold text-sm">{o.title}</div>
              <div className="text-[11px] text-ink-muted mt-0.5 leading-snug">{o.sub}</div>
              {active && (
                <span className="check-in absolute top-2 right-2 w-6 h-6 rounded-full bg-amber grid place-items-center">
                  <Check className="w-3.5 h-3.5 text-white"/>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function StepActivity({ survey, pick }: { survey: Survey; pick: PickFn }) {
  const opts: { id: Activity; title: string; sub: string; bars: number }[] = [
    { id: "sedentary",   title: "Sedentary",      sub: "Desk job · little or no exercise", bars: 1 },
    { id: "light",       title: "Lightly active", sub: "1-3 light sessions a week",        bars: 2 },
    { id: "moderate",    title: "Moderate",       sub: "3-5 sessions a week or active job", bars: 3 },
    { id: "active",      title: "Active",         sub: "6-7 sessions a week",              bars: 4 },
    { id: "very_active", title: "Very active",    sub: "Twice a day or physical labour",   bars: 5 },
  ];
  return (
    <Section title="How active are you?" subtitle="Including walking, sport, and any exercise.">
      <div className="space-y-2.5">
        {opts.map((o, i) => {
          const active = survey.activityLevel === o.id;
          return (
            <button key={o.id} onClick={() => pick("activityLevel", o.id)}
              style={{ animationDelay: `${i * 55}ms` }}
              className={cn(
                "rise w-full flex items-center gap-3 p-4 rounded-2xl border-2 text-left transition-all duration-200",
                active
                  ? "opt-selected border-amber bg-amber-light/40 shadow-lift ring-2 ring-amber/25"
                  : "border-line bg-surface hover:border-ink/20 hover:-translate-y-0.5 hover:shadow-soft active:scale-[0.98]"
              )}>
              {/* Intensity equalizer — instant read of the level */}
              <div className="flex items-end gap-[3px] h-6 w-7 shrink-0">
                {[1, 2, 3, 4, 5].map((b) => (
                  <span key={b}
                    className={cn("w-1 rounded-full transition-all duration-300",
                      b <= o.bars ? (active ? "bg-amber" : "bg-ink/30") : "bg-ink/10")}
                    style={{ height: `${b * 20}%` }}/>
                ))}
              </div>
              <div className="flex-1">
                <div className="font-semibold text-sm">{o.title}</div>
                <div className="text-xs text-ink-muted">{o.sub}</div>
              </div>
              {active && (
                <span className="check-in w-7 h-7 rounded-full bg-amber grid place-items-center shrink-0">
                  <Check className="w-4 h-4 text-white"/>
                </span>
              )}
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
        <div className="rise">
          <Label icon={<Dumbbell className="w-3.5 h-3.5"/>}>Training style</Label>
          <div className="grid grid-cols-2 gap-2">
            {trainOpts.map((o) => {
              const active = survey.trainingType === o.id;
              return (
                <button key={o.id} onClick={() => { buzz(); setSurvey({ ...survey, trainingType: o.id }); }}
                  className={cn(
                    "flex items-center gap-2 p-3 rounded-2xl border-2 text-left transition-all duration-200 active:scale-95",
                    active
                      ? "opt-selected border-amber bg-amber-light/40 shadow-soft"
                      : "border-line bg-surface hover:border-ink/20"
                  )}>
                  <span className={cn("text-xl transition-transform duration-200", active && "scale-125")}>{o.emoji}</span>
                  <span className="font-semibold text-sm">{o.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rise" style={{ animationDelay: "80ms" }}>
          <FluidSlider
            icon={<UtensilsCrossed className="w-3.5 h-3.5"/>} label="Meals per day" unit="meals/day"
            min={2} max={6} step={1}
            value={survey.mealsPerDay ?? 3}
            onChange={(v) => setSurvey({ ...survey, mealsPerDay: v })}
            marks={["2", "3", "4", "5", "6"]}
          />
        </div>

        <div className="rise" style={{ animationDelay: "160ms" }}>
          <FluidSlider
            icon={<Moon className="w-3.5 h-3.5"/>} label="Average sleep" unit="hours/night"
            min={4} max={10} step={0.5}
            value={survey.sleepHours ?? 7}
            onChange={(v) => setSurvey({ ...survey, sleepHours: v })}
            marks={["4h", "7h", "10h"]}
          />
          {survey.sleepHours != null && survey.sleepHours < 6 && (
            <div className="phase-in mt-2 text-[11px] text-terra flex items-start gap-1.5">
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
    buzz();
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
        <div className="rise">
          <Label icon={<Salad className="w-3.5 h-3.5"/>}>Diet</Label>
          <div className="grid grid-cols-2 gap-2">
            {dietOpts.map((o) => {
              const active = survey.dietPreference === o.id;
              return (
                <button key={o.id}
                  onClick={() => { buzz(); setSurvey({ ...survey, dietPreference: o.id, isVeg: o.id === "vegetarian" || o.id === "vegan" }); }}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-2xl border-2 text-left transition-all duration-200 active:scale-95",
                    active
                      ? "opt-selected border-amber bg-amber-light/40 shadow-soft"
                      : "border-line bg-surface hover:border-ink/20"
                  )}>
                  <span className={cn("text-2xl transition-transform duration-200", active && "scale-125")}>{o.emoji}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm">{o.title}</div>
                    {o.sub && <div className="text-[11px] text-ink-muted">{o.sub}</div>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rise" style={{ animationDelay: "70ms" }}>
          <Label icon={<Soup className="w-3.5 h-3.5"/>}>Cuisine you eat most (optional)</Label>
          <div className="flex flex-wrap gap-2">
            {cuisines.map((c) => {
              const active = survey.cuisine === c;
              return (
                <button key={c} onClick={() => { buzz(); setSurvey({ ...survey, cuisine: active ? null : c }); }}
                  className={cn(
                    "px-3.5 py-2 rounded-full border-2 text-sm font-semibold transition-all duration-200 active:scale-90",
                    active ? "border-ink bg-ink text-bg shadow-soft scale-105" : "border-line bg-surface text-ink-muted hover:border-ink/30"
                  )}>{c}</button>
              );
            })}
          </div>
        </div>

        <div className="rise" style={{ animationDelay: "140ms" }}>
          <Label icon={<Heart className="w-3.5 h-3.5"/>}>Health conditions (tap any that apply)</Label>
          <div className="flex flex-wrap gap-2">
            {conditions.map((c) => {
              const active = survey.healthConditions.includes(c.id);
              return (
                <button key={c.id} onClick={() => toggleCondition(c.id)}
                  className={cn(
                    "px-3 py-2 rounded-full border-2 text-sm font-semibold transition-all duration-200 flex items-center gap-1.5 active:scale-90",
                    active ? "border-terra bg-terra-light text-terra scale-105" : "border-line bg-surface text-ink-muted hover:border-ink/30"
                  )}>
                  <span>{c.emoji}</span>{c.label}
                  {active && <X className="w-3 h-3"/>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rise" style={{ animationDelay: "210ms" }}>
          <Label icon={<Ban className="w-3.5 h-3.5"/>}>Foods to avoid (allergies, dislikes)</Label>
          <input
            type="text"
            placeholder="e.g. peanuts, mushrooms, lactose"
            value={survey.dislikedFoods}
            onChange={(e) => setSurvey({ ...survey, dislikedFoods: e.target.value.slice(0, 200) })}
            className="w-full bg-surface border border-line rounded-2xl px-4 py-3 text-sm outline-none focus:border-amber/50 focus:ring-2 focus:ring-amber/20 transition"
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
  // 0..1 position along the pace spectrum, for the live gauge.
  const paceRatio = wPerWeek == null ? 0 : Math.min(1, Math.abs(wPerWeek) / 1.3);

  return (
    <Section title="What's your target?" subtitle="Pick a goal weight and a realistic timeframe.">
      <div className="space-y-5">
        <div className="rise">
          <StepperInput icon={<Target className="w-3.5 h-3.5"/>} label="Target weight" unit="kg"
            min={30} max={300} step={0.5}
            value={survey.targetWeightKg}
            onChange={(v) => setSurvey({ ...survey, targetWeightKg: v })}/>
        </div>

        <div className="rise" style={{ animationDelay: "70ms" }}>
          <FluidSlider
            icon={<Calendar className="w-3.5 h-3.5"/>} label="Timeframe" unit="weeks"
            min={1} max={52} step={1}
            value={survey.targetTimeWeeks ?? 12}
            onChange={(v) => setSurvey({ ...survey, targetTimeWeeks: v })}
            marks={["1w", "13w", "26w", "52w"]}
          />
        </div>

        {wPerWeek !== null && (
          <div className={cn(
            "rise rounded-2xl p-4 border transition-colors duration-300",
            tooFast ? "bg-terra-light border-terra/30 text-terra" : "bg-amber-light border-amber/30 text-amber"
          )} style={{ animationDelay: "140ms" }}>
            <div className="flex items-center gap-2">
              {tooFast ? <AlertTriangle className="w-4 h-4"/> : <Sparkles className="w-4 h-4"/>}
              <div className="font-semibold text-sm">{paceLabel}</div>
              <div className="tnum ml-auto text-sm font-bold">
                {wPerWeek > 0 ? "+" : ""}{wPerWeek.toFixed(2)} kg/wk
              </div>
            </div>
            {/* Live pace gauge — slides as the numbers change */}
            <div className="relative mt-3 h-2 rounded-full overflow-hidden"
              style={{ background: "linear-gradient(to right, rgb(var(--forest) / .5), rgb(var(--amber) / .6), rgb(var(--terra) / .7))" }}>
              <div className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-current shadow transition-[left] duration-300 ease-out"
                style={{ left: `calc(${paceRatio * 100}% - 7px)` }}/>
            </div>
            <div className="text-xs mt-2 opacity-90">
              {tooFast
                ? "That pace usually costs muscle, not just fat — consider a longer timeframe."
                : "A pace your body can actually keep. Good call."}
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}

// The "building" phases cycle while the API call runs — the wait becomes a show.
const BUILD_PHASES = [
  { label: "Reading your profile", sub: "sex, age, build, routine" },
  { label: "Computing BMR + TDEE", sub: "your engine's idle and cruise burn" },
  { label: "Setting the calorie line", sub: "matched to your pace and timeframe" },
  { label: "Splitting your macros", sub: "protein first, then carbs and fat" },
  { label: "Coach agent writing your plan", sub: "tips tuned to your cuisine and habits" },
];

function StepPlan({ loading, plan, edited, setEdited, regen, error }: {
  loading: boolean; plan: Plan | null; edited: any; setEdited: any; regen: () => void; error: string | null;
}) {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    if (!loading) return;
    setPhase(0);
    const t = setInterval(() => setPhase((p) => Math.min(BUILD_PHASES.length - 1, p + 1)), 1400);
    return () => clearInterval(t);
  }, [loading]);

  if (loading || !plan) {
    return (
      <Section title="Building your plan" subtitle="Numbers first, then AI advice tailored to you.">
        <div className="bg-surface rounded-2xl border border-line p-10 text-center overflow-hidden relative">
          {/* Orbiting builder — the five-agent mark, working */}
          <div className="relative mx-auto w-24 h-24 mb-6">
            <div className="absolute inset-0 rounded-full border-2 border-dashed border-amber/30"
              style={{ animation: "planOrbit 6s linear infinite" }}/>
            <div className="absolute inset-2 rounded-full border-2 border-dashed border-pulse/25"
              style={{ animation: "planOrbit 4s linear infinite reverse" }}/>
            <div className="absolute inset-0 grid place-items-center">
              <div className="w-14 h-14 rounded-full bg-amber-light grid place-items-center">
                <Sparkles className="w-7 h-7 text-amber animate-pulse"/>
              </div>
            </div>
          </div>

          {/* Phase readout */}
          <div key={phase} className="phase-in">
            <div className="font-display font-bold">{BUILD_PHASES[phase].label}</div>
            <div className="text-xs text-ink-muted mt-1">{BUILD_PHASES[phase].sub}</div>
          </div>

          {/* Phase dots */}
          <div className="flex justify-center gap-1.5 mt-5">
            {BUILD_PHASES.map((_, i) => (
              <span key={i} className={cn(
                "h-1.5 rounded-full transition-all duration-500",
                i <= phase ? "w-6 bg-amber" : "w-1.5 bg-line"
              )}/>
            ))}
          </div>

          {error && (
            <div className="mt-6">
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
      <div className="rise bg-surface rounded-2xl border border-line shadow-soft p-5 mb-4">
        <div className="text-[10px] uppercase tracking-wider text-ink-faint font-semibold mb-1">AI summary</div>
        <p className="text-sm leading-relaxed">{plan.narrative.summary}</p>
      </div>

      {/* Editable macro cards — numbers count up on reveal */}
      <div className="grid grid-cols-2 gap-3 mb-3">
        {([
          { key: "calories", label: "Calories", unit: "kcal/day", color: "rgb(var(--amber))", bg: "bg-amber-light" },
          { key: "protein",  label: "Protein",  unit: "g/day",    color: "rgb(var(--forest))", bg: "bg-forest-light" },
          { key: "carbs",    label: "Carbs",    unit: "g/day",    color: "rgb(var(--terra))",  bg: "bg-terra-light" },
          { key: "fat",      label: "Fat",      unit: "g/day",    color: "rgb(var(--plum))",   bg: "bg-plum-light" },
        ] as const).map((m, i) => (
          <div key={m.key} className="rise" style={{ animationDelay: `${i * 80}ms` }}>
            <EditCard label={m.label} unit={m.unit} color={m.color} bg={m.bg}
              value={edited[m.key]} onChange={(v) => setEdited({ ...edited, [m.key]: v })}/>
          </div>
        ))}
      </div>

      <div className="rise bg-surface rounded-2xl border border-line p-4 mb-3 text-xs text-ink-muted" style={{ animationDelay: "320ms" }}>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><div className="tnum font-bold text-ink"><CountUp value={b.bmr}/></div><div className="text-[10px] uppercase tracking-wider">BMR</div></div>
          <div><div className="tnum font-bold text-ink"><CountUp value={b.tdee}/></div><div className="text-[10px] uppercase tracking-wider">TDEE</div></div>
          <div><div className="tnum font-bold text-ink">{b.weeklyKgChange > 0 ? "+" : ""}{b.weeklyKgChange.toFixed(2)}</div><div className="text-[10px] uppercase tracking-wider">kg/week</div></div>
        </div>
        {b.proteinPerKg && b.referenceWeightKg && (
          <div className="text-[10px] text-ink-faint text-center mt-2">
            Protein set at {b.proteinPerKg} g/kg of {b.referenceWeightKg} kg reference weight.
          </div>
        )}
      </div>

      {plan.narrative.tips.length > 0 && (
        <div className="rise bg-surface rounded-2xl border border-line shadow-soft p-4 mb-3" style={{ animationDelay: "400ms" }}>
          <div className="text-[10px] uppercase tracking-wider text-ink-faint font-semibold mb-2">Tips for you</div>
          <ul className="space-y-2">
            {plan.narrative.tips.map((t, i) => (
              <li key={i} className="flex gap-2 text-sm">
                <span className="text-pulse font-bold">·</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {plan.narrative.warnings.length > 0 && (
        <div className="rise bg-terra-light border border-terra/30 rounded-2xl p-4 mb-3" style={{ animationDelay: "460ms" }}>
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
      <div className="rise bg-surface rounded-2xl border border-line shadow-soft p-5 mb-3">
        <div className="text-[10px] uppercase tracking-wider text-ink-faint font-semibold mb-2">Daily targets</div>
        <div className="grid grid-cols-4 gap-2 text-center">
          <Tile v={edited.calories} l="kcal" c="rgb(var(--amber))"/>
          <Tile v={`${edited.protein}g`} l="protein" c="rgb(var(--forest))"/>
          <Tile v={`${edited.carbs}g`} l="carbs" c="rgb(var(--terra))"/>
          <Tile v={`${edited.fat}g`} l="fat" c="rgb(var(--plum))"/>
        </div>
      </div>
      <div className="rise bg-surface rounded-2xl border border-line shadow-soft p-4 text-sm text-ink-muted" style={{ animationDelay: "80ms" }}>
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

// Continuous fluid bar with a glow sweep — reads as momentum, not a checklist.
function FluidProgress({ current, total }: { current: number; total: number }) {
  const pct = (current / total) * 100;
  return (
    <div className="relative h-2 rounded-full bg-line overflow-hidden">
      <div
        className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out overflow-hidden"
        style={{ width: `${pct}%`, background: "linear-gradient(90deg, rgb(var(--pulse)), rgb(var(--pulse-2)))" }}
      >
        <div className="absolute inset-y-0 w-1/3 bg-white/30 blur-[2px]"
          style={{ animation: "planGlowSweep 1.8s ease-in-out infinite" }}/>
      </div>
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

// Number entry with ± steppers — thumb-friendly, still supports typing.
function StepperInput({ icon, label, unit, value, onChange, min, max, step }: {
  icon: React.ReactNode; label: string; unit: string;
  value: number | null; onChange: (v: number | null) => void;
  min: number; max: number; step: number;
}) {
  const [text, setText] = useState<string>(value != null ? String(value) : "");
  useEffect(() => { setText(value != null ? String(value) : ""); }, [value]);

  function nudge(delta: number) {
    buzz();
    const base = value ?? (min + max) / 2;
    const next = Math.round((base + delta) / step) * step;
    const clamped = Math.max(min, Math.min(max, Number(next.toFixed(1))));
    onChange(clamped);
  }

  return (
    <div>
      <Label icon={icon}>{label}</Label>
      <div className="flex items-center bg-surface border border-line rounded-2xl px-2 py-2 gap-1 focus-within:border-amber/50 focus-within:ring-2 focus-within:ring-amber/20 transition">
        <button type="button" onClick={() => nudge(-step)} aria-label={`Decrease ${label}`}
          className="w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-bg text-ink-muted hover:text-ink transition active:scale-90">
          <Minus className="w-4 h-4"/>
        </button>
        <input
          type="text"
          inputMode="decimal"
          value={text}
          placeholder={`${min}–${max}`}
          className="flex-1 min-w-0 outline-none text-2xl font-display font-bold tabular-nums bg-transparent text-center"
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
        <span className="text-sm font-semibold text-ink-faint pr-1">{unit}</span>
        <button type="button" onClick={() => nudge(step)} aria-label={`Increase ${label}`}
          className="w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-bg text-ink-muted hover:text-ink transition active:scale-90">
          <Plus className="w-4 h-4"/>
        </button>
      </div>
    </div>
  );
}

// Range slider with a gradient fill that tracks the thumb + big live number.
function FluidSlider({ icon, label, unit, min, max, step, value, onChange, marks }: {
  icon: React.ReactNode; label: string; unit: string;
  min: number; max: number; step: number;
  value: number; onChange: (v: number) => void;
  marks?: string[];
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <Label icon={icon}>{label}</Label>
      <div className="bg-surface border border-line rounded-2xl p-4">
        <div className="flex items-baseline justify-between mb-3">
          <span key={value} className="phase-in font-display text-4xl font-bold tabular-nums">{value}</span>
          <span className="text-xs text-ink-muted font-semibold uppercase">{unit}</span>
        </div>
        <input
          type="range" min={min} max={max} step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full fluid-range"
          style={{
            background: `linear-gradient(to right, rgb(var(--amber)) ${pct}%, rgb(var(--ink) / 0.08) ${pct}%)`,
          }}
        />
        {marks && (
          <div className="flex justify-between text-[10px] text-ink-faint mt-2 font-semibold">
            {marks.map((m) => <span key={m}>{m}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}

// Eased count-up for revealed numbers.
function CountUp({ value, duration = 800 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{shown.toLocaleString()}</>;
}

function EditCard({ label, unit, color, bg, value, onChange }: { label: string; unit: string; color: string; bg: string; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState<string>(String(value));
  useEffect(() => { setText(String(value)); }, [value]);
  return (
    <div className={`${bg} rounded-2xl p-3 text-center transition-transform duration-200 focus-within:scale-[1.03] focus-within:shadow-lift`}>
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
