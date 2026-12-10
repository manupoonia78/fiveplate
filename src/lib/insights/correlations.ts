import type { IntakeWindow } from "./intake";

// Correlation engine v1 — the first "almost predict".
//
// Hand-written rules joining the 7-day intake window against blood-panel
// history. No ML, no magic: each rule states the pattern it watches, the
// mechanism it worries about, and fires only when BOTH sides of the join
// have real data. Findings feed the Body page ("Patterns" section) and the
// DailyInsight prompt so the coach can cite them.
//
// Evaluated on request with a daily cache — same cadence a nightly job
// would give, without needing separate infra. A Vercel cron can later warm
// the same cache key.

export type PanelForRules = {
  takenAt: string | Date;
  markers: { key: string; label: string; value: number; unit: string; refLow: number | null; refHigh: number | null; status: string }[];
};

export type CorrelationFinding = {
  id: string;
  severity: "flag" | "watch" | "info";
  title: string;                       // one-line pattern statement
  detail: string;                      // mechanism + what to do, 1-2 sentences
  metric?: { label: string; value: string };
  basis: "intake+panel" | "intake" | "panel";
};

type MarkerSeries = { key: string; label: string; unit: string; points: { at: Date; value: number; refLow: number | null; refHigh: number | null; status: string }[] };

function seriesFor(panels: PanelForRules[], key: string): MarkerSeries | null {
  const points: MarkerSeries["points"] = [];
  let label = key, unit = "";
  for (const p of panels) {
    const m = p.markers.find((x) => x.key === key);
    if (!m) continue;
    label = m.label; unit = m.unit;
    points.push({ at: new Date(p.takenAt), value: m.value, refLow: m.refLow, refHigh: m.refHigh, status: m.status });
  }
  if (!points.length) return null;
  points.sort((a, b) => a.at.getTime() - b.at.getTime());
  return { key, label, unit, points };
}

function latest(s: MarkerSeries) { return s.points[s.points.length - 1]; }

// Rising = latest value is >5% above the previous reading (needs ≥2 panels).
function isRising(s: MarkerSeries): boolean {
  if (s.points.length < 2) return false;
  const prev = s.points[s.points.length - 2].value;
  return latest(s).value > prev * 1.05;
}
function isFalling(s: MarkerSeries): boolean {
  if (s.points.length < 2) return false;
  const prev = s.points[s.points.length - 2].value;
  return latest(s).value < prev * 0.95;
}
function isHigh(s: MarkerSeries): boolean {
  const l = latest(s);
  return l.status === "high" || l.status === "critical" || (l.refHigh != null && l.value > l.refHigh);
}
function isLow(s: MarkerSeries): boolean {
  const l = latest(s);
  return l.status === "low" || (l.refLow != null && l.value < l.refLow);
}

export type CorrelationInput = {
  intake: IntakeWindow;
  panels: PanelForRules[];             // newest first or any order; series sorts internally
  profile: { goalType?: string | null; dailyProteinG?: number | null; isVeg?: boolean };
};

export function evaluateCorrelations({ intake, panels, profile }: CorrelationInput): CorrelationFinding[] {
  const out: CorrelationFinding[] = [];
  const a = intake.avgPerLoggedDay;
  const enoughIntake = intake.daysLogged >= 3; // 1-2 days is noise, not a pattern

  const ldl = seriesFor(panels, "ldl");
  const hba1c = seriesFor(panels, "hba1c");
  const trig = seriesFor(panels, "triglycerides");
  const hb = seriesFor(panels, "hemoglobin");
  const vitd = seriesFor(panels, "vitamin_d");

  // 1. Fiber ↓ + LDL ↑ — the flagship rule.
  if (enoughIntake && a.fiber < 22 && ldl && (isHigh(ldl) || isRising(ldl))) {
    out.push({
      id: "fiber-ldl",
      severity: "flag",
      title: `Fiber averaging ${a.fiber}g/day while LDL ${isRising(ldl) ? "trends up" : "sits high"}`,
      detail: `Soluble fiber binds cholesterol in the gut — sustained low fiber is the intake pattern most correlated with LDL drift. Your last reading: ${latest(ldl).value} ${ldl.unit}. Legumes, oats and vegetables close the gap fastest.`,
      metric: { label: "fiber vs LDL", value: `${a.fiber}g/day · LDL ${latest(ldl).value}${ldl.unit}` },
      basis: "intake+panel",
    });
  }

  // 2. Sugar ↑ + HbA1c near/over range.
  if (enoughIntake && a.sugar > 60 && hba1c && (isHigh(hba1c) || latest(hba1c).value >= 5.7 || isRising(hba1c))) {
    out.push({
      id: "sugar-hba1c",
      severity: "flag",
      title: `${a.sugar}g sugar/day with HbA1c at ${latest(hba1c).value}${hba1c.unit}`,
      detail: `Your 90-day glucose marker is ${isRising(hba1c) ? "rising" : "at the top of range"} while sugar intake runs high. Cutting sweetened drinks and desserts is the single highest-leverage move before the next panel.`,
      metric: { label: "sugar vs HbA1c", value: `${a.sugar}g/day · ${latest(hba1c).value}${hba1c.unit}` },
      basis: "intake+panel",
    });
  }

  // 3. Refined-carb load + triglycerides.
  if (enoughIntake && trig && (isHigh(trig) || isRising(trig)) && a.carbs > 300) {
    out.push({
      id: "carbs-triglycerides",
      severity: "flag",
      title: `${a.carbs}g carbs/day while triglycerides ${isRising(trig) ? "climb" : "sit high"}`,
      detail: `Triglycerides respond to carbohydrate load faster than any other lipid — yours read ${latest(trig).value} ${trig.unit}. Swapping refined carbs for protein at one meal a day usually moves this within a quarter.`,
      metric: { label: "carbs vs trig", value: `${a.carbs}g/day · ${latest(trig).value}${trig.unit}` },
      basis: "intake+panel",
    });
  }

  // 4. Sustained sodium excess — intake-only, no marker needed.
  if (enoughIntake) {
    const heavyDays = intake.daily.filter((d) => d.meals > 0 && d.sodium > 2300).length;
    if (a.sodium > 2600 && heavyDays >= 3) {
      out.push({
        id: "sodium-sustained",
        severity: "watch",
        title: `Sodium over 2,300mg on ${heavyDays} of the last ${intake.days} days`,
        detail: `Averaging ${a.sodium.toLocaleString()}mg/day. Sustained excess drives blood pressure and water retention — restaurant meals and packaged snacks are the usual source.`,
        metric: { label: "avg sodium", value: `${a.sodium.toLocaleString()}mg/day` },
        basis: "intake",
      });
    }
  }

  // 5. Protein short of plan while goal depends on it.
  const pTarget = profile.dailyProteinG;
  if (enoughIntake && pTarget && a.protein < pTarget * 0.7 && (profile.goalType === "gain" || profile.goalType === "recomp" || profile.goalType === "lose")) {
    out.push({
      id: "protein-adherence",
      severity: "watch",
      title: `Protein at ${Math.round((a.protein / pTarget) * 100)}% of your ${Math.round(pTarget)}g plan`,
      detail: `For a ${profile.goalType} goal this is the lever that protects muscle. The ${Math.round(pTarget - a.protein)}g/day gap compounds — front-load protein at breakfast and lunch.`,
      metric: { label: "protein adherence", value: `${a.protein}g of ${Math.round(pTarget)}g` },
      basis: "intake",
    });
  }

  // 6. Low hemoglobin on a mostly-plant window — iron absorption watch.
  if (hb && isLow(hb) && intake.vegRatio >= 0.7) {
    out.push({
      id: "hemoglobin-iron",
      severity: "watch",
      title: `Hemoglobin below range on a ${Math.round(intake.vegRatio * 100)}% plant week`,
      detail: `Plant iron (non-heme) absorbs poorly without vitamin C alongside it. Pair legumes/greens with citrus or amla, and retest next panel — reading: ${latest(hb).value} ${hb.unit}.`,
      metric: { label: "hemoglobin", value: `${latest(hb).value}${hb.unit}` },
      basis: "intake+panel",
    });
  }

  // 7. Vitamin D below range — panel-only nudge.
  if (vitd && isLow(vitd)) {
    out.push({
      id: "vitamin-d",
      severity: "info",
      title: `Vitamin D below range (${latest(vitd).value} ${vitd.unit})`,
      detail: `Food barely moves this one — sunlight and supplementation do. Worth raising with your doctor before the next panel.`,
      metric: { label: "vitamin D", value: `${latest(vitd).value}${vitd.unit}` },
      basis: "panel",
    });
  }

  // 8. Positive reinforcement — fiber up + LDL falling. Prediction cuts both ways.
  if (enoughIntake && a.fiber >= 28 && ldl && isFalling(ldl)) {
    out.push({
      id: "fiber-ldl-win",
      severity: "info",
      title: `Fiber at ${a.fiber}g/day — and LDL is moving down`,
      detail: `Two panels, downward LDL, high-fiber window in between. This is the loop working. Keep the legumes coming.`,
      metric: { label: "LDL trend", value: `${ldl.points[ldl.points.length - 2].value} → ${latest(ldl).value}${ldl.unit}` },
      basis: "intake+panel",
    });
  }

  const rank = { flag: 0, watch: 1, info: 2 } as const;
  return out.sort((x, y) => rank[x.severity] - rank[y.severity]);
}
