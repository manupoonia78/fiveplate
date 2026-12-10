import type { IntakeWindow, IntakeDay } from "./intake";
import type { HydrationWindow } from "./hydration";
import type { PanelForRules } from "./correlations";

/*
 * Advisory engine — the thing the Body tab is actually for.
 *
 * The old daily insight scored you against a target and told you the gap
 * ("9g of 22g fiber, 69% behind"). That is a restatement of the ring, not an
 * insight: it tells the user something they can already see, and gives them
 * nothing to do about it.
 *
 * Every advisory here must carry four things, in this order:
 *   1. FINDING   — what the data says, over a named window, with real numbers.
 *   2. RISK      — the mechanism: what sustained exposure like this does to a
 *                  body. Named consequences, not "this isn't ideal".
 *   3. ACTION    — one concrete thing to do at the next meal / today, with a
 *                  food and a portion where possible.
 *   4. WINDOW    — "last 7 days", "last 2 days". A finding without a window is
 *                  a vibe.
 *
 * Rules are deterministic. No LLM: a health claim attached to a hallucinated
 * number is the worst possible output, and the shape above is exactly what
 * rules are good at. Multi-signal rules (short sleep AND high sodium, low burn
 * AND surplus intake) are the ones that earn the product — they're things the
 * user cannot see by looking at any single ring.
 *
 * Language rules, enforced by review not by types:
 *   - "associated with" / "raises your risk of", never "you have".
 *   - No diagnosis, no drug advice, no calorie floors below 1200 endorsed.
 *   - Every risk sentence has to survive a doctor reading it.
 */

export type AdvisorySeverity = "flag" | "watch" | "info" | "win";

export type AdvisoryDomain =
  | "fiber" | "sodium" | "sugar" | "fat" | "protein" | "hydration"
  | "energy" | "sleep" | "caffeine" | "movement" | "alcohol" | "bloodwork";

export type Advisory = {
  /** Stable per rule — the client de-dupes notifications on this. */
  id: string;
  domain: AdvisoryDomain;
  severity: AdvisorySeverity;
  /** The finding. Leads with the number. ≤ 90 chars. */
  title: string;
  /** The mechanism — what this exposure does over time. */
  risk: string;
  /** One imperative, specific, doable-today step. */
  action: string;
  /** Supporting readout, e.g. { label: "fiber · 7d", value: "41g of 175g" }. */
  metric?: { label: string; value: string };
  /** "last 7 days", "last 2 days", "last night". */
  window: string;
  /** 0-100. Ranking only — never shown. */
  priority: number;
  /** Worth interrupting someone's day for. */
  notify: boolean;
};

/** Device-only signals. HealthKit/Health Connect never reach the database, so
 *  the client posts them with the request rather than us inventing a sync. */
export type DeviceSignals = {
  /** Last night, minutes. */
  sleepMinutes?: number | null;
  /** Mean over the nights we have, minutes. */
  sleepAvgMinutes?: number | null;
  nightsWithSleep?: number | null;
  /** Active (exercise) kcal per day, most recent first. */
  activeKcalByDay?: number[] | null;
  /** Basal kcal today — used for the energy-balance rules. */
  basalKcal?: number | null;
  stepsByDay?: number[] | null;
  restingHr?: number | null;
};

export type AdvisoryProfile = {
  sex?: string | null;
  age?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  goalType?: string | null;
  activityLevel?: string | null;
  isVeg?: boolean | null;
  dailyCalories?: number | null;
  dailyProteinG?: number | null;
  dailyFatG?: number | null;
};

export type AdvisoryInput = {
  intake: IntakeWindow;
  hydration: HydrationWindow;
  panels: PanelForRules[];
  profile: AdvisoryProfile;
  /** Caffeine mg per day over the same window, most recent day first. */
  caffeineByDay?: number[];
  /** Grams of ethanol per day over the same window, most recent day first. */
  alcoholGByDay?: number[];
  device?: DeviceSignals;
};

// ── reference values ──────────────────────────────────────────────────────
// Every threshold below is a published population guideline, not a vibe.
const FIBER_TARGET_G = 25;        // most guidance sits at 25-38g/day
const SODIUM_LIMIT_MG = 2300;     // WHO / FDA daily upper bound
const SODIUM_HIGH_MG = 3500;      // "this is a lot" territory
const SODIUM_LOW_MG = 1200;       // low enough to matter if you're sweating
const SUGAR_LIMIT_G = 50;         // WHO free-sugar upper bound
const FAT_ENERGY_CEILING = 0.38;  // fraction of calories from fat
const WATER_SHORT_FRACTION = 0.7; // "meaningfully short" of the day's target
const SLEEP_SHORT_MIN = 390;      // 6h30m
const SLEEP_BAD_MIN = 360;        // 6h
const CAFFEINE_LIMIT_MG = 400;

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const round = (v: number) => Math.round(v);
const g = (v: number) => `${Math.round(v)}g`;
const mg = (v: number) => `${Math.round(v).toLocaleString("en-US")}mg`;
const L = (ml: number) => `${(ml / 1000).toFixed(1)}L`;
const hm = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, "0")}m`;

function loggedDays(intake: IntakeWindow): IntakeDay[] {
  return intake.daily.filter((d) => d.meals > 0);
}

/** Most recent N logged days, newest first. */
function recent(intake: IntakeWindow, n: number): IntakeDay[] {
  return loggedDays(intake).slice(-n).reverse();
}

function sum(days: IntakeDay[], key: keyof Omit<IntakeDay, "date">): number {
  return days.reduce((a, d) => a + (d[key] as number), 0);
}

function marker(panels: PanelForRules[], key: string) {
  const sorted = [...panels].sort(
    (a, b) => new Date(b.takenAt).getTime() - new Date(a.takenAt).getTime(),
  );
  for (const p of sorted) {
    const m = p.markers.find((x) => x.key === key);
    if (m) return m;
  }
  return null;
}

/** Mifflin-St Jeor. Used only to catch dangerous under-eating, never to set a
 *  target — the plan owns targets. */
function estimateBmr(p: AdvisoryProfile): number | null {
  if (!p.weightKg || !p.heightCm || !p.age) return null;
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  return p.sex === "female" ? base - 161 : base + 5;
}

// ── the rules ─────────────────────────────────────────────────────────────

export function buildAdvisories(input: AdvisoryInput): Advisory[] {
  const { intake, hydration, panels, profile, device } = input;
  const out: Advisory[] = [];
  const logged = loggedDays(intake);
  const last2 = recent(intake, 2);
  const last3 = recent(intake, 3);
  const avg = intake.avgPerLoggedDay;
  const veg = profile.isVeg === true || intake.vegRatio > 0.7;

  const sleepLast = device?.sleepMinutes ?? null;
  const sleepAvg = device?.sleepAvgMinutes ?? null;
  const active2 = (device?.activeKcalByDay ?? []).slice(0, 2);
  const activeAvg2 = active2.length ? active2.reduce((a, b) => a + b, 0) / active2.length : null;
  const steps2 = (device?.stepsByDay ?? []).slice(0, 2);
  const stepsAvg2 = steps2.length ? steps2.reduce((a, b) => a + b, 0) / steps2.length : null;

  // Not enough material to say anything honest.
  if (logged.length === 0) {
    return [{
      id: "no-data",
      domain: "energy",
      severity: "info",
      title: "Nothing logged yet — the model has no signal to read",
      risk: "Every advisory below this line is a join across meals, water, sleep "
        + "and bloodwork. With no meals in the window there's nothing to join, "
        + "and a guess dressed up as a finding is worse than silence.",
      action: "Log your next meal from the + button. Three days is enough for the first real read.",
      window: "last 7 days",
      priority: 40,
      notify: false,
    }];
  }

  // ── 1. Fiber over the week ──────────────────────────────────────────────
  {
    const total = sum(logged, "fiber");
    const target = FIBER_TARGET_G * logged.length;
    const pct = target > 0 ? total / target : 1;
    if (pct < 0.75) {
      const severe = pct < 0.45;
      out.push({
        id: "fiber-week-low",
        domain: "fiber",
        severity: severe ? "flag" : "watch",
        title: `${g(total)} of fiber across ${logged.length} logged days — target was ${g(target)}`,
        risk: severe
          ? "Fiber this low for a week is the single most common driver of "
            + "constipation and hard stools, and it starves the gut bacteria that "
            + "produce butyrate — the fuel your colon lining runs on. Sustained, "
            + "low fiber intake is associated with higher LDL cholesterol, sharper "
            + "post-meal blood-sugar spikes, and higher long-term colorectal risk."
          : "Under-target fiber blunts the two things fiber is actually for: it "
            + "slows glucose absorption (flatter energy, fewer crashes) and it binds "
            + "bile acids so your liver pulls cholesterol out of circulation. Below "
            + "target, both effects fade and hunger returns faster after meals.",
        action: veg
          ? `Put 1 cup of cooked rajma, chana or black beans in your next meal — that alone is 12-15g. A pear or 2 tbsp chia takes you the rest of the way.`
          : `Add 1 cup of beans or lentils to your next meal (12-15g), and swap one refined-grain side for oats, barley or brown rice.`,
        metric: { label: `fiber · ${logged.length}d`, value: `${g(total)} of ${g(target)}` },
        window: `last ${intake.days} days`,
        priority: severe ? 88 : 70,
        notify: severe,
      });
    } else if (pct >= 1) {
      out.push({
        id: "fiber-week-win",
        domain: "fiber",
        severity: "win",
        title: `${g(total)} of fiber across ${logged.length} days — you're above target`,
        risk: "This is the intake range associated with lower LDL, steadier "
          + "post-meal glucose and a gut microbiome that produces enough "
          + "short-chain fatty acids to keep the colon lining fed.",
        action: "Keep whatever you did — it's the cheapest lever you have on your lipid panel.",
        metric: { label: `fiber · ${logged.length}d`, value: `${g(total)} of ${g(target)}` },
        window: `last ${intake.days} days`,
        priority: 30,
        notify: false,
      });
    }
  }

  // ── 2. Sodium over the last 2 days ──────────────────────────────────────
  if (last2.length >= 1) {
    const avg2 = sum(last2, "sodium") / last2.length;
    if (avg2 > SODIUM_LIMIT_MG) {
      const severe = avg2 > SODIUM_HIGH_MG;
      const waterShort = hydration.todayMl < hydration.goalMl * WATER_SHORT_FRACTION;
      out.push({
        id: "sodium-recent-high",
        domain: "sodium",
        severity: severe ? "flag" : "watch",
        title: `${mg(avg2)} of sodium a day over your last ${last2.length === 1 ? "logged day" : "2 logged days"}`,
        risk: (severe
          ? "That's over 1.5× the daily upper bound. At this level your body holds "
            + "extra water to keep blood sodium concentration steady — that's the "
            + "puffiness, the ring that won't come off, and a real rise in blood "
            + "pressure within a day or two. "
          : "That's past the 2,300mg daily bound. Sustained, it raises blood "
            + "pressure and the workload on your kidneys, and it's the most common "
            + "reason weight jumps a kilo overnight without any fat gain. ")
          + (waterShort
            ? "You're also short on water today, which concentrates it further — the two together are worse than either alone."
            : ""),
        action: waterShort
          ? `Drink ${L(Math.max(500, hydration.goalMl - hydration.todayMl))} more water today, and make your next meal home-cooked — restaurant and packaged food is where almost all of this comes from, not the salt shaker.`
          : "Make your next meal home-cooked and skip the pickle/papad/sauce sides — restaurant and packaged food carries several times the sodium of the same dish at home.",
        metric: { label: "sodium · 2d avg", value: `${mg(avg2)} vs ${mg(SODIUM_LIMIT_MG)}` },
        window: `last ${last2.length} logged ${last2.length === 1 ? "day" : "days"}`,
        priority: severe ? 92 : 74,
        notify: true,
      });
    } else if (avg2 < SODIUM_LOW_MG && (activeAvg2 ?? 0) > 500) {
      // The mirror case nobody warns about: low sodium + heavy sweating.
      out.push({
        id: "sodium-low-active",
        domain: "sodium",
        severity: "watch",
        title: `Only ${mg(avg2)} of sodium a day while burning ${round(activeAvg2!)} active kcal`,
        risk: "Sodium is what holds fluid in your bloodstream and carries the "
          + "nerve signal that fires a muscle. Training hard on an intake this "
          + "low — while drinking plenty of plain water — is the standard recipe "
          + "for cramps, light-headedness on standing, and the flat, heavy-legged "
          + "sessions people usually blame on carbs.",
        action: "Salt your next two meals properly, or take an electrolyte drink after your next session. You're not in the group that needs to restrict.",
        metric: { label: "sodium · 2d avg", value: mg(avg2) },
        window: `last ${last2.length} logged days`,
        priority: 66,
        notify: true,
      });
    }
  }

  // ── 3. Fat load over the week (sharpened by a real LDL if we have one) ──
  {
    const fatKcal = sum(logged, "fat") * 9;
    const totalKcal = sum(logged, "calories");
    const share = totalKcal > 0 ? fatKcal / totalKcal : 0;
    const ldl = marker(panels, "ldl");
    const ldlHigh = ldl && (ldl.status === "high" || ldl.status === "critical");
    if (totalKcal > 0 && (share > FAT_ENERGY_CEILING || ldlHigh)) {
      const totalFat = sum(logged, "fat");
      out.push({
        id: ldlHigh ? "fat-week-high-ldl" : "fat-week-high",
        domain: ldlHigh ? "bloodwork" : "fat",
        severity: ldlHigh ? "flag" : "watch",
        title: ldlHigh
          ? `LDL ${ldl!.value}${ldl!.unit} on your panel, and ${round(share * 100)}% of this week's calories came from fat`
          : `${round(share * 100)}% of this week's calories came from fat (${g(totalFat)})`,
        risk: ldlHigh
          ? "Your own bloodwork already flags LDL, and dietary saturated fat is "
            + "the intake lever with the most direct effect on it — LDL is the "
            + "particle that deposits into artery walls, which is how "
            + "cardiovascular risk accumulates silently over years. This is the "
            + "one finding here worth taking to a doctor with the panel in hand."
          : "A fat share this high usually means fried food, cream, cheese or "
            + "ghee-heavy cooking is doing most of the work. The saturated portion "
            + "raises LDL cholesterol, and because fat is 9 kcal/g it also makes "
            + "an over-target day very easy to hit without feeling full.",
        action: ldlHigh
          ? "Swap two fried/cream-based meals this week for grilled or steamed, and add a soluble-fiber source (oats, beans, apples) daily — that combination is what actually moves LDL between panels."
          : "Cook your next two meals with a measured spoon of oil instead of pouring, and put the fried side back on the shelf.",
        metric: { label: "fat share · 7d", value: `${round(share * 100)}% of calories` },
        window: `last ${intake.days} days`,
        priority: ldlHigh ? 95 : 68,
        notify: true,
      });
    }
  }

  // ── 4. Sugar over the week (sharpened by HbA1c) ─────────────────────────
  {
    const avgSugar = avg.sugar;
    const a1c = marker(panels, "hba1c");
    const a1cHigh = a1c && (a1c.status === "high" || a1c.status === "critical");
    if (avgSugar > SUGAR_LIMIT_G || (a1cHigh && avgSugar > 35)) {
      out.push({
        id: a1cHigh ? "sugar-week-high-a1c" : "sugar-week-high",
        domain: a1cHigh ? "bloodwork" : "sugar",
        severity: a1cHigh ? "flag" : "watch",
        title: a1cHigh
          ? `HbA1c ${a1c!.value}${a1c!.unit} on your panel, and you're averaging ${g(avgSugar)} of sugar a day`
          : `${g(avgSugar)} of sugar a day — the daily bound is ${g(SUGAR_LIMIT_G)}`,
        risk: a1cHigh
          ? "HbA1c is a three-month average of your blood glucose, and yours is "
            + "already outside range. Continued sugar at this level keeps that "
            + "average climbing, which is the path to insulin resistance and "
            + "type 2 diabetes — and it's largely reversible at this stage."
          : "Free sugar at this level drives sharp glucose spikes and the insulin "
            + "response that follows, which is what produces the 3pm crash and the "
            + "hunger an hour after eating. Sustained, it's associated with rising "
            + "fasting insulin, higher triglycerides and fat accumulation in the liver.",
        action: "Find your single biggest sugar source (sweet chai/coffee, a dessert, or a soft drink) and cut it for the next 3 days. Pair anything sweet with protein or fiber so it doesn't hit your bloodstream alone.",
        metric: { label: "sugar · daily avg", value: `${g(avgSugar)} of ${g(SUGAR_LIMIT_G)}` },
        window: `last ${intake.days} days`,
        priority: a1cHigh ? 93 : 72,
        notify: true,
      });
    }
  }

  // ── 5. Protein adherence ────────────────────────────────────────────────
  if (profile.dailyProteinG && avg.protein < profile.dailyProteinG * 0.75) {
    const gap = profile.dailyProteinG - avg.protein;
    const cutting = profile.goalType === "lose" || profile.goalType === "cut";
    out.push({
      id: "protein-week-low",
      domain: "protein",
      severity: cutting ? "flag" : "watch",
      title: `${g(avg.protein)} of protein a day against your ${g(profile.dailyProteinG)} plan`,
      risk: cutting
        ? "You're eating at a deficit on low protein, which is the combination "
          + "that costs muscle rather than fat. Lost muscle lowers your resting "
          + "metabolic rate, which is exactly why weight comes back after a "
          + "restrictive phase. Protein is also the most satiating macro — being "
          + "short makes the deficit harder to hold."
        : "Protein is what repairs the tissue you damage training and what keeps "
          + "you full between meals. Chronically under target, recovery slows, "
          + "strength stalls, and appetite gets harder to manage because the "
          + "fullness signal never properly fires.",
      action: veg
        ? `Add ${g(Math.min(40, gap))} to your next meal: 150g paneer (~27g), a cup of curd (~11g), or 100g soya chunks (~52g).`
        : `Add ${g(Math.min(40, gap))} to your next meal: 2 eggs (~12g), 100g chicken breast (~31g), or a cup of Greek yogurt (~17g).`,
      metric: { label: "protein · daily avg", value: `${g(avg.protein)} of ${g(profile.dailyProteinG)}` },
      window: `last ${intake.days} days`,
      priority: cutting ? 84 : 65,
      notify: cutting,
    });
  }

  // ── 6. Hydration across the week ────────────────────────────────────────
  {
    const hyDays = hydration.daily.filter((d) => d.entries > 0);
    const shortDays = hyDays.filter((d) => d.totalMl < hydration.goalMl * WATER_SHORT_FRACTION);
    if (hyDays.length >= 2 && shortDays.length >= Math.ceil(hyDays.length * 0.6)) {
      out.push({
        id: "hydration-week-short",
        domain: "hydration",
        severity: "watch",
        title: `${shortDays.length} of your last ${hyDays.length} logged days finished under ${L(hydration.goalMl * WATER_SHORT_FRACTION)}`,
        risk: "Running mildly dehydrated most days is the most under-rated item "
          + "on this screen. It shows up first as afternoon headaches, fatigue "
          + "and hunger that's actually thirst; sustained, it concentrates urine "
          + "(the main modifiable risk factor for kidney stones) and adds "
          + "measurable strain to blood pressure.",
        action: `Put ${L(hydration.goalMl / 3)} in before noon tomorrow — front-loading is the only version of this that works. Log it and the pattern breaks.`,
        metric: { label: "water · avg/day", value: `${L(hydration.avgPerLoggedDayMl)} of ${L(hydration.goalMl)}` },
        window: `last ${hydration.days} days`,
        priority: 62,
        notify: true,
      });
    }
  }

  // ── 7. Sleep × sodium / sugar — the joins nobody can see themselves ─────
  if (sleepLast != null && sleepLast < SLEEP_SHORT_MIN) {
    const avg2Sodium = last2.length ? sum(last2, "sodium") / last2.length : 0;
    const bad = sleepLast < SLEEP_BAD_MIN;
    if (avg2Sodium > SODIUM_LIMIT_MG) {
      out.push({
        id: "sleep-sodium-stack",
        domain: "sleep",
        severity: "flag",
        title: `${hm(sleepLast)} of sleep on top of ${mg(avg2Sodium)} of sodium a day`,
        risk: "These two push the same lever. Short sleep raises overnight "
          + "cortisol and sympathetic tone; high sodium raises fluid volume. "
          + "Stacked, they produce a measurably higher blood pressure the next "
          + "day, and short sleep independently raises ghrelin and lowers leptin "
          + "— so you'll also be hungrier, specifically for salt and fast carbs, "
          + "which is how the loop keeps itself going.",
        action: "Keep today's meals home-cooked and unsalted at the table, drink to your water target, and protect tonight's sleep — no caffeine after 2pm.",
        metric: { label: "sleep · last night", value: hm(sleepLast) },
        window: "last night",
        priority: 96,
        notify: true,
      });
    } else if (avg.sugar > SUGAR_LIMIT_G) {
      out.push({
        id: "sleep-sugar-stack",
        domain: "sleep",
        severity: "flag",
        title: `${hm(sleepLast)} of sleep with sugar averaging ${g(avg.sugar)} a day`,
        risk: "One short night measurably lowers insulin sensitivity the next "
          + "day — your body handles the same sugar worse than it did yesterday. "
          + "Short sleep also shifts appetite toward sweet, fast carbs, so the "
          + "day after a bad night is the day the sugar number climbs.",
        action: "Front-load protein and fiber at breakfast today and hold the sweet stuff until after a meal, not on an empty stomach.",
        metric: { label: "sleep · last night", value: hm(sleepLast) },
        window: "last night",
        priority: 90,
        notify: true,
      });
    } else {
      out.push({
        id: "sleep-short",
        domain: "sleep",
        severity: bad ? "watch" : "info",
        title: `${hm(sleepLast)} of sleep last night`,
        risk: "Under about 7 hours, ghrelin (hunger) rises and leptin (fullness) "
          + "falls, insulin sensitivity drops for the following day, and training "
          + "recovery slows. Nothing else on this screen gets easier while sleep "
          + "is short — it's upstream of appetite, glucose handling and adherence.",
        action: "Treat today as a maintenance day rather than a hard-deficit one, and get tonight to 7h+. Caffeine has a ~6h half-life — cut it off by early afternoon.",
        metric: { label: "sleep · last night", value: hm(sleepLast) },
        window: "last night",
        priority: bad ? 76 : 52,
        notify: bad,
      });
    }
  } else if (sleepAvg != null && sleepAvg < SLEEP_SHORT_MIN && (device?.nightsWithSleep ?? 0) >= 3) {
    out.push({
      id: "sleep-week-short",
      domain: "sleep",
      severity: "watch",
      title: `Averaging ${hm(sleepAvg)} a night across ${device!.nightsWithSleep} nights`,
      risk: "A sustained sleep debt is associated with higher fasting glucose, "
        + "higher blood pressure and a measurable increase in daily calorie "
        + "intake — most of it from snacks after 8pm. It also blunts the "
        + "training adaptation you're paying for with the sessions.",
      action: "Move bedtime 30 minutes earlier for the next three nights. Nothing else on this list responds as fast for as little effort.",
      metric: { label: "sleep · avg", value: hm(sleepAvg) },
      window: `last ${device!.nightsWithSleep} nights`,
      priority: 71,
      notify: true,
    });
  }

  // ── 8. Movement vs intake over the last 2 days ──────────────────────────
  if (activeAvg2 != null && last2.length >= 1) {
    const avgIntake2 = sum(last2, "calories") / last2.length;
    const bmr = estimateBmr(profile);
    const burn = (bmr ?? 0) + activeAvg2;
    const surplus = bmr ? avgIntake2 - burn : null;
    const lowMove = activeAvg2 < 220 || (stepsAvg2 != null && stepsAvg2 < 4500);

    if (lowMove && surplus != null && surplus > 350) {
      const weeklyKg = (surplus * 7) / 7700;
      out.push({
        id: "energy-surplus-low-move",
        domain: "energy",
        severity: "watch",
        title: `${round(activeAvg2)} active kcal a day while eating ${round(avgIntake2)} — about ${round(surplus)} over your burn`,
        risk: `Held at this rate, that's roughly ${weeklyKg.toFixed(1)}kg of fat gain a `
          + "week in pure arithmetic. Two low-movement days also drop muscle glucose "
          + "uptake noticeably — the same meal produces a bigger blood-sugar rise on "
          + "a sedentary day than on an active one, which is why the surplus doesn't "
          + "land evenly.",
        action: "Get a 30-minute walk in today — that's ~150-200 kcal and, more usefully, it puts the next meal's glucose into muscle instead of storage.",
        metric: { label: "balance · 2d", value: `+${round(surplus)} kcal/day` },
        window: "last 2 days",
        priority: 78,
        notify: true,
      });
    } else if (lowMove) {
      out.push({
        id: "movement-low",
        domain: "movement",
        severity: "info",
        title: stepsAvg2 != null
          ? `${round(stepsAvg2).toLocaleString("en-US")} steps a day over the last 2 days`
          : `${round(activeAvg2)} active kcal a day over the last 2 days`,
        risk: "Two consecutive low-movement days measurably reduce insulin "
          + "sensitivity and blunt the muscle's ability to pull glucose out of "
          + "the blood after meals. It's also the fastest way for a plan that's "
          + "working on paper to stop working in practice.",
        action: "A 30-minute walk today closes most of the gap. Put it after your largest meal for the biggest effect on post-meal glucose.",
        metric: stepsAvg2 != null
          ? { label: "steps · 2d avg", value: round(stepsAvg2).toLocaleString("en-US") }
          : { label: "active · 2d avg", value: `${round(activeAvg2)} kcal` },
        window: "last 2 days",
        priority: 55,
        notify: false,
      });
    }
  }

  // ── 9. Under-eating (the rule that keeps this honest) ───────────────────
  {
    const bmr = estimateBmr(profile);
    if (bmr && last3.length >= 3) {
      const avg3 = sum(last3, "calories") / last3.length;
      if (avg3 > 0 && avg3 < bmr * 0.85) {
        out.push({
          id: "energy-under-bmr",
          domain: "energy",
          severity: "flag",
          title: `${round(avg3)} kcal a day over 3 days — under your estimated resting burn of ${round(bmr)}`,
          risk: "Eating below resting metabolic rate for days at a time is not a "
            + "faster deficit. The body defends it: thyroid output and NEAT (the "
            + "fidgeting, walking and posture you don't count) drop, muscle is "
            + "broken down for fuel alongside fat, and in women it's one of the "
            + "most common causes of a missed or irregular cycle. Hair thinning "
            + "and cold hands follow the same mechanism.",
          action: "Bring the next two days back up to at least your resting burn, weighted toward protein. A deficit works from a maintenance baseline, not from the floor.",
          metric: { label: "intake · 3d avg", value: `${round(avg3)} kcal vs ${round(bmr)} resting` },
          window: "last 3 logged days",
          priority: 94,
          notify: true,
        });
      }
    }
  }

  // ── 10. Caffeine ────────────────────────────────────────────────────────
  {
    const caff = input.caffeineByDay ?? [];
    const today = caff[0] ?? 0;
    if (today > CAFFEINE_LIMIT_MG) {
      out.push({
        id: "caffeine-high",
        domain: "caffeine",
        severity: sleepLast != null && sleepLast < SLEEP_SHORT_MIN ? "watch" : "info",
        title: `${mg(today)} of caffeine today — the guideline ceiling is ${mg(CAFFEINE_LIMIT_MG)}`,
        risk: "Caffeine has a half-life of about six hours, so a late-afternoon "
          + "dose is still at half strength at bedtime. It doesn't stop you "
          + "falling asleep so much as it flattens deep sleep — which is the part "
          + "that does the recovery, and the reason a short night follows a heavy "
          + "coffee day even when you slept the same hours.",
        action: "Make anything after 2pm decaf. If you're already short on sleep, today is the day that actually matters.",
        metric: { label: "caffeine · today", value: mg(today) },
        window: "today",
        priority: 50,
        notify: false,
      });
    }
  }

  // ── 10b. Alcohol ────────────────────────────────────────────────────────
  {
    const drinks = input.alcoholGByDay ?? [];
    const weekG = drinks.reduce((a, b) => a + b, 0);
    // UK low-risk guidance: 14 units/week = 112g of ethanol.
    const weekUnits = weekG / 8;
    const drinkingDays = drinks.filter((d) => d > 0).length;
    const last2G = (drinks[0] ?? 0) + (drinks[1] ?? 0);

    if (weekUnits >= 14) {
      const severe = weekUnits >= 25;
      out.push({
        id: "alcohol-week-high",
        domain: "alcohol",
        severity: severe ? "flag" : "watch",
        title: `${weekUnits.toFixed(1)} units of alcohol this week across ${drinkingDays} ${drinkingDays === 1 ? "day" : "days"}`,
        risk: (severe
          ? "That's well past the 14-unit weekly guideline. At this level the "
            + "liver is processing ethanol most days, which drives fat "
            + "accumulation in liver tissue and raises blood pressure and "
            + "triglycerides — all of it reversible, and all of it invisible "
            + "until a panel says so. "
          : "That's at the 14-unit weekly low-risk guideline. Beyond it, the "
            + "risk curve for blood pressure, liver fat and several cancers "
            + "starts climbing rather than staying flat. ")
          + "Alcohol also suppresses REM and deep sleep for the whole night, "
          + "not just the hours right after — which is why the day after a few "
          + "drinks feels like a short night even when the hours were the same.",
        action: drinkingDays >= 5
          ? "Take two consecutive alcohol-free days this week. Consecutive matters more than total — it's the recovery window the liver actually uses."
          : "Keep the next two days dry, and when you do drink, put it more than 3 hours before bed so it's cleared before deep sleep starts.",
        metric: { label: "alcohol · 7d", value: `${weekUnits.toFixed(1)} units (${Math.round(weekG)}g)` },
        window: `last ${intake.days} days`,
        priority: severe ? 89 : 69,
        notify: severe,
      });
    } else if (last2G / 8 >= 6 && sleepLast != null && sleepLast < SLEEP_SHORT_MIN) {
      out.push({
        id: "alcohol-sleep-stack",
        domain: "alcohol",
        severity: "watch",
        title: `${(last2G / 8).toFixed(1)} units in two days, and ${hm(sleepLast)} of sleep last night`,
        risk: "Alcohol is a sedative on the way in and a stimulant on the way "
          + "out — it shortens the time to fall asleep and then fragments the "
          + "second half of the night, cutting REM specifically. A short night "
          + "on top of that compounds next-day appetite and insulin resistance.",
        action: "Make tonight dry and aim for 7h+. If you're drinking tomorrow, finish more than 3 hours before bed and match each drink with water.",
        metric: { label: "alcohol · 2d", value: `${(last2G / 8).toFixed(1)} units` },
        window: "last 2 days",
        priority: 73,
        notify: true,
      });
    }
  }

  // ── 11. Bloodwork markers that intake can move ─────────────────────────
  {
    const vitD = marker(panels, "vitamin_d");
    if (vitD && (vitD.status === "low" || vitD.status === "critical")) {
      out.push({
        id: "vitd-low",
        domain: "bloodwork",
        severity: "watch",
        title: `Vitamin D ${vitD.value}${vitD.unit} on your latest panel — below range`,
        risk: "Low vitamin D is associated with reduced calcium absorption and "
          + "bone density over time, more frequent infections, and low mood in "
          + "winter months. Food alone rarely fixes a deficiency — this is one of "
          + "the few findings here where the answer is a conversation with a doctor.",
        action: "Take the panel to your doctor and ask about supplementation and a recheck in 8-12 weeks. Sunlight and fortified foods help but rarely close a real deficit alone.",
        metric: { label: "vitamin D", value: `${vitD.value}${vitD.unit}` },
        window: "latest panel",
        priority: 80,
        notify: false,
      });
    }

    const hb = marker(panels, "hemoglobin");
    if (hb && (hb.status === "low" || hb.status === "critical")) {
      out.push({
        id: "hemoglobin-low",
        domain: "bloodwork",
        severity: "flag",
        title: `Hemoglobin ${hb.value}${hb.unit} — below range${veg ? ", on a mostly plant-based week" : ""}`,
        risk: "Low hemoglobin means less oxygen carried per unit of blood — the "
          + "fatigue, breathlessness on stairs and poor training tolerance that "
          + "people usually put down to being unfit. "
          + (veg
            ? "Plant (non-heme) iron absorbs several times worse than iron from meat, which makes a plant-forward week the most common setting for this."
            : "It needs a cause identified, not just more spinach."),
        action: veg
          ? "Pair every iron source (dal, spinach, jaggery, chana) with vitamin C — lemon, amla, citrus — at the same meal, and keep tea/coffee an hour away from meals since both block absorption. Then take the panel to a doctor."
          : "Take this panel to a doctor — low hemoglobin needs its cause identified, not just diet changes.",
        metric: { label: "hemoglobin", value: `${hb.value}${hb.unit}` },
        window: "latest panel",
        priority: 97,
        notify: false,
      });
    }
  }

  // ── 12. Consistency (last, and only when it's the real problem) ─────────
  if (intake.daysLogged <= Math.floor(intake.days / 2) && intake.daysLogged > 0) {
    out.push({
      id: "logging-sparse",
      domain: "energy",
      severity: "info",
      title: `${intake.daysLogged} of ${intake.days} days logged — the joins above are running on partial data`,
      risk: "Every multi-signal finding on this screen (sleep against sodium, "
        + "burn against intake) needs consecutive days to be true rather than "
        + "coincidental. Gaps don't just weaken the read, they bias it: the days "
        + "people skip logging are systematically the heavier ones.",
      action: "Log three days back to back — even roughly. That's the point where the pattern rules start firing on real evidence.",
      window: `last ${intake.days} days`,
      priority: 45,
      notify: false,
    });
  }

  // Rank: severity first (a flag always outranks a watch), magnitude second.
  const sevRank: Record<AdvisorySeverity, number> = { flag: 3, watch: 2, info: 1, win: 0 };
  out.sort((a, b) =>
    sevRank[b.severity] - sevRank[a.severity] || b.priority - a.priority);

  // Never fire more than two notifications from one read — past that it's
  // noise and the user turns the whole channel off.
  let notified = 0;
  for (const a of out) {
    if (a.notify && notified < 2) notified++;
    else a.notify = false;
  }

  return out.map((a) => ({ ...a, priority: clamp(a.priority) }));
}
