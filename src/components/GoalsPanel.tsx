"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Target, Pencil, Sparkles, TrendingDown, TrendingUp, Minus, ChevronRight, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

type Goals = {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
};

type Period = "day" | "week";

type GoalMeta = {
  goalType: "lose" | "maintain" | "gain" | "recomp" | null;
  weightKg: number | null;
  targetWeightKg: number | null;
  targetTimeWeeks: number | null;
  planSummary: string | null;
  planTips: string[];
  planWarnings: string[];
  goalsSetAt: string | null;
};

const MACROS: { key: keyof Goals; label: string; unit: string; color: string; bg: string }[] = [
  { key: "calories", label: "Calories", unit: "kcal", color: "rgb(var(--amber))", bg: "bg-amber-light" },
  { key: "protein",  label: "Protein",  unit: "g",    color: "rgb(var(--forest))", bg: "bg-forest-light" },
  { key: "carbs",    label: "Carbs",    unit: "g",    color: "rgb(var(--terra))", bg: "bg-terra-light" },
  { key: "fat",      label: "Fat",      unit: "g",    color: "rgb(var(--plum))", bg: "bg-plum-light" },
];

const GOAL_META: Record<string, { label: string; icon: any; color: string; bg: string }> = {
  lose:     { label: "Losing weight",  icon: TrendingDown, color: "rgb(var(--terra))", bg: "bg-terra-light" },
  gain:     { label: "Gaining weight", icon: TrendingUp,   color: "rgb(var(--forest))", bg: "bg-forest-light" },
  maintain: { label: "Maintaining",    icon: Minus,        color: "rgb(var(--ink))", bg: "bg-bg" },
  recomp:   { label: "Recomp",         icon: Target,       color: "rgb(var(--amber))", bg: "bg-amber-light" },
};

export function GoalsPanel({
  username, isMe, goals, meta,
}: { username: string; isMe: boolean; goals: Goals; meta?: GoalMeta }) {
  const [period, setPeriod] = useState<Period>("day");
  const [totals, setTotals] = useState<{ calories: number; protein: number; carbs: number; fat: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [showTips, setShowTips] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/users/${username}/nutrition?period=${period}`)
      .then((r) => r.json())
      .then((d) => setTotals(d.totals))
      .finally(() => setLoading(false));
  }, [period, username]);

  const hasAnyGoal = goals.calories || goals.protein || goals.carbs || goals.fat;
  const multiplier = period === "day" ? 1 : 7;
  const goalKind = meta?.goalType ? GOAL_META[meta.goalType] : null;

  if (!hasAnyGoal) {
    return (
      <div className="bg-gradient-to-br from-pulse-light via-bg to-plum-light rounded-2xl border border-line shadow-soft p-6 mb-4 text-center">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-surface text-pulse grid place-items-center mb-3 shadow-soft">
          <Target className="w-6 h-6"/>
        </div>
        <div className="font-display text-lg font-bold">
          {isMe ? "Build your macro plan" : "No plan set"}
        </div>
        <p className="text-xs text-ink-muted mt-1 max-w-xs mx-auto leading-relaxed">
          {isMe
            ? "Take a quick survey and our AI will tailor a calorie + macro plan to your body and goal."
            : `${username} hasn't built a plan yet.`}
        </p>
        {isMe && (
          <Link href="/goals/plan" className="btn-amber mt-4 inline-flex">
            <Sparkles className="w-4 h-4"/> Build with AI
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="bg-surface rounded-2xl border border-line shadow-soft mb-4 overflow-hidden">
      {/* Plan header strip — only when a goal type is known */}
      {goalKind && meta && (
        <div className={`${goalKind.bg} px-4 py-3 flex items-center gap-3`}>
          <div className="w-9 h-9 rounded-xl bg-surface grid place-items-center shadow-soft" style={{ color: goalKind.color }}>
            <goalKind.icon className="w-4 h-4"/>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] uppercase tracking-wider font-bold opacity-70" style={{ color: goalKind.color }}>
              Active plan
            </div>
            <div className="text-sm font-bold truncate" style={{ color: goalKind.color }}>
              {goalKind.label}
              {meta.weightKg && meta.targetWeightKg && meta.weightKg !== meta.targetWeightKg && (
                <span className="font-semibold opacity-80">
                  {" "}· {meta.weightKg}→{meta.targetWeightKg} kg
                  {meta.targetTimeWeeks ? ` · ${meta.targetTimeWeeks} wk` : ""}
                </span>
              )}
            </div>
          </div>
          {isMe && (
            <Link href="/goals/plan" className="text-xs font-semibold flex items-center gap-0.5" style={{ color: goalKind.color }}>
              Edit <ChevronRight className="w-3.5 h-3.5"/>
            </Link>
          )}
        </div>
      )}

      <div className="p-4">
        {/* Period toggle */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-pulse"/>
            <div className="font-semibold text-sm">Progress</div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex gap-1 bg-bg rounded-full p-0.5">
              {(["day", "week"] as Period[]).map((p) => (
                <button key={p} onClick={() => setPeriod(p)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-semibold transition",
                    period === p ? "bg-surface shadow-soft text-ink" : "text-ink-muted hover:text-ink"
                  )}>
                  {p === "day" ? "Today" : "Week"}
                </button>
              ))}
            </div>
            {isMe && !goalKind && (
              <Link href="/settings#goals" className="text-ink-muted hover:text-ink" title="Edit goals">
                <Pencil className="w-4 h-4"/>
              </Link>
            )}
          </div>
        </div>

        {loading || !totals ? (
          <div className="py-6 text-center"><Loader2 className="w-5 h-5 animate-spin mx-auto text-ink-faint"/></div>
        ) : (
          <div className="space-y-3">
            {MACROS.map((m) => {
              const goalRaw = goals[m.key];
              if (goalRaw == null) return null;
              const goal = goalRaw * multiplier;
              const consumed = totals[m.key as keyof typeof totals];
              return <GoalBar key={m.key} label={m.label} unit={m.unit} consumed={consumed} goal={goal} color={m.color}/>;
            })}
          </div>
        )}

        {/* AI summary + tips */}
        {meta?.planSummary && (
          <div className="mt-4 pt-4 border-t border-line">
            <div className="flex items-start gap-2">
              <Sparkles className="w-3.5 h-3.5 text-pulse mt-0.5 shrink-0"/>
              <p className="text-xs text-ink-muted leading-relaxed">{meta.planSummary}</p>
            </div>
            {(meta.planTips?.length ?? 0) > 0 && (
              <button onClick={() => setShowTips(!showTips)}
                className="text-[11px] font-semibold text-pulse mt-2 flex items-center gap-0.5 hover:underline">
                {showTips ? "Hide tips" : `${meta.planTips.length} tips`} <ChevronRight className={cn("w-3 h-3 transition", showTips && "rotate-90")}/>
              </button>
            )}
            {showTips && meta.planTips && (
              <ul className="mt-2 space-y-1.5">
                {meta.planTips.map((t, i) => (
                  <li key={i} className="flex gap-2 text-xs text-ink-muted">
                    <span className="text-pulse font-bold">·</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {meta?.planWarnings && meta.planWarnings.length > 0 && (
          <div className="mt-3 bg-terra-light border border-terra/20 rounded-xl p-3 flex gap-2">
            <AlertTriangle className="w-4 h-4 text-terra shrink-0 mt-0.5"/>
            <div className="text-xs text-terra space-y-1">
              {meta.planWarnings.map((w, i) => <p key={i}>{w}</p>)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function GoalBar({
  label, unit, consumed, goal, color,
}: { label: string; unit: string; consumed: number; goal: number; color: string }) {
  const pct = Math.min(150, (consumed / goal) * 100);
  const barPct = Math.min(100, pct);
  const remaining = Math.max(0, goal - consumed);
  const over = consumed > goal;

  return (
    <div>
      <div className="flex items-baseline justify-between mb-1.5">
        <div className="text-xs font-semibold text-ink">{label}</div>
        <div className="text-xs text-ink-muted">
          <span className="font-bold tabular-nums" style={{ color }}>{Math.round(consumed).toLocaleString()}</span>
          <span className="text-ink-faint"> / {Math.round(goal).toLocaleString()} {unit}</span>
        </div>
      </div>
      <div className="relative h-2.5 rounded-full overflow-hidden bg-bg">
        <div
          className="absolute top-0 left-0 h-full rounded-full transition-[width]"
          style={{ width: `${barPct}%`, background: over ? "rgb(var(--terra))" : color }}
        />
        {over && <div className="absolute top-0 right-0 h-full w-[2px] bg-terra"/>}
      </div>
      <div className="flex items-center justify-between text-[10px] mt-1">
        <span className="text-ink-faint font-semibold">{Math.round(pct)}%</span>
        <span className={over ? "text-terra font-semibold" : "text-ink-faint"}>
          {over ? `${Math.round(consumed - goal).toLocaleString()} ${unit} over` : `${Math.round(remaining).toLocaleString()} ${unit} left`}
        </span>
      </div>
    </div>
  );
}
