import type { IntakeWindow } from "./intake";
import type { HydrationWindow } from "./hydration";
import type { PanelForRules } from "./correlations";

// Body Score — one number for the whole model. People chase single numbers;
// this one is health-positive by construction: you raise it by eating fiber,
// hitting protein, drinking enough, keeping lipids in range and logging
// consistently — not by starving. Also the natural competition metric.
//
// Five components, equal weight. Each is 0-100 and explains itself.
//
// Hydration carries full weight rather than a token slice: chronic mild
// dehydration is one of the few daily inputs that visibly moves kidney
// markers, blood pressure and lipid panels over months — and unlike a lipid
// panel, we can measure it every single day.

export type BodyScoreComponent = {
  key: "fiber" | "protein" | "hydration" | "lipids" | "consistency";
  label: string;
  score: number;         // 0-100
  weight: number;        // fraction of the total
  note: string;          // one-line "why this number"
};

export type BodyScore = {
  score: number;         // 0-100 weighted total
  label: string;         // "Excellent" | "Solid" | "Building" | "Needs work"
  provisional: boolean;  // true until a blood panel exists — lipids run on a neutral prior
  components: BodyScoreComponent[];
};

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

export function computeBodyScore(input: {
  intake: IntakeWindow;
  hydration: HydrationWindow;
  panels: PanelForRules[];
  profile: { dailyProteinG?: number | null };
}): BodyScore {
  const { intake, hydration, panels, profile } = input;
  const a = intake.avgPerLoggedDay;

  // Fiber consistency — days at ≥25g matter more than one lentil binge.
  const loggedDays = intake.daily.filter((d) => d.meals > 0);
  const fiberDays = loggedDays.filter((d) => d.fiber >= 25).length;
  const fiberScore = loggedDays.length
    ? clamp((fiberDays / loggedDays.length) * 70 + clamp((a.fiber / 30) * 100) * 0.3)
    : 0;

  // Protein adherence — avg vs plan, capped so overshooting doesn't score extra.
  const pTarget = profile.dailyProteinG ?? null;
  const proteinScore = pTarget
    ? clamp((a.protein / pTarget) * 100)
    : clamp((a.protein / 100) * 100); // no plan yet — 100g/day as a neutral bar

  // Lipid trend — % of latest-panel markers in range, nudged by LDL direction.
  let lipidScore = 70; // neutral prior until a panel exists
  let lipidNote = "No panel yet — upload one and this becomes your real lipid read.";
  const sorted = [...panels].sort((x, y) => new Date(y.takenAt).getTime() - new Date(x.takenAt).getTime());
  const latestPanel = sorted[0];
  if (latestPanel && latestPanel.markers.length) {
    const inRange = latestPanel.markers.filter((m) => m.status === "normal").length;
    lipidScore = (inRange / latestPanel.markers.length) * 100;
    lipidNote = `${inRange}/${latestPanel.markers.length} markers in range on your latest panel.`;
    // LDL direction across the last two panels moves the needle ±10.
    const prevPanel = sorted[1];
    const ldlNow = latestPanel.markers.find((m) => m.key === "ldl");
    const ldlPrev = prevPanel?.markers.find((m) => m.key === "ldl");
    if (ldlNow && ldlPrev) {
      if (ldlNow.value < ldlPrev.value * 0.95) { lipidScore += 10; lipidNote += " LDL trending down."; }
      else if (ldlNow.value > ldlPrev.value * 1.05) { lipidScore -= 10; lipidNote += " LDL trending up."; }
    }
    lipidScore = clamp(lipidScore);
  }

  // Hydration — scored on *how many days you hit the target*, not the weekly
  // average, because 4L on Sunday does not undo four dry weekdays. A small
  // shortfall is treated gently (the ratio term), a habit of hitting it is
  // what actually earns the score.
  const hydrationDays = hydration.daily.filter((d) => d.entries > 0);
  const onTargetDays = hydrationDays.filter((d) => d.totalMl >= hydration.goalMl).length;
  const goalL = (hydration.goalMl / 1000).toFixed(1);
  let hydrationScore = 0;
  let hydrationNote = "No water logged yet — start logging and this becomes a real read.";
  if (hydrationDays.length) {
    const ratio = clamp((hydration.avgPerLoggedDayMl / hydration.goalMl) * 100);
    hydrationScore = clamp((onTargetDays / hydrationDays.length) * 70 + ratio * 0.3);
    hydrationNote =
      `${onTargetDays}/${hydrationDays.length} logged days at ${goalL}L+ · avg ` +
      `${(hydration.avgPerLoggedDayMl / 1000).toFixed(1)}L`;
  }

  // Consistency — the stream only predicts if it's fed.
  const consistencyScore = clamp((intake.daysLogged / intake.days) * 100);

  // Five equal components. Kept explicit rather than computed so the weights
  // are greppable when someone asks "why did my score move?".
  const W = 0.2;
  const components: BodyScoreComponent[] = [
    {
      key: "fiber", label: "Fiber consistency", score: Math.round(fiberScore), weight: W,
      note: loggedDays.length
        ? `${fiberDays}/${loggedDays.length} logged days at 25g+ · avg ${a.fiber}g`
        : "No logged days this week.",
    },
    {
      key: "protein", label: "Protein adherence", score: Math.round(proteinScore), weight: W,
      note: pTarget ? `${a.protein}g of your ${Math.round(pTarget)}g plan` : `${a.protein}g/day (no plan set — using 100g bar)`,
    },
    {
      key: "hydration", label: "Hydration", score: Math.round(hydrationScore), weight: W,
      note: hydrationNote,
    },
    { key: "lipids", label: "Lipid panel", score: Math.round(lipidScore), weight: W, note: lipidNote },
    {
      key: "consistency", label: "Logging streak", score: Math.round(consistencyScore), weight: W,
      note: `${intake.daysLogged}/${intake.days} days logged`,
    },
  ];

  const score = Math.round(components.reduce((s, c) => s + c.score * c.weight, 0));
  const label = score >= 85 ? "Excellent" : score >= 70 ? "Solid" : score >= 50 ? "Building" : "Needs work";

  return { score, label, provisional: !latestPanel, components };
}
