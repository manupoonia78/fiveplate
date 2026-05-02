// Deterministic macro / TDEE calculator. We compute baseline numbers locally
// (so they're always sensible) and only ask Gemini for the personalized
// narrative on top.

export type GoalSurvey = {
  goalType: "lose" | "maintain" | "gain" | "recomp";
  sex: "male" | "female" | "other";
  age: number;
  heightCm: number;
  weightKg: number;
  bodyType: "thin" | "average" | "athletic" | "heavy";
  activityLevel: "sedentary" | "light" | "moderate" | "active" | "very_active";
  targetWeightKg: number;
  targetTimeWeeks: number;
  isVeg?: boolean;

  // Optional lifestyle/context — used to personalize the narrative and
  // fine-tune macros. Not required for a baseline calculation.
  dietPreference?: "omnivore" | "eggetarian" | "vegetarian" | "vegan" | "pescatarian";
  trainingType?: "none" | "cardio" | "resistance" | "mixed" | "sport";
  mealsPerDay?: number;          // 2..6
  sleepHours?: number;           // 4..10
  cuisine?: string;              // e.g. "indian", "south-indian", "mediterranean"
  healthConditions?: string[];   // e.g. ["diabetes","pcos","hypertension","none"]
  dislikedFoods?: string;        // free text
};

export type Baseline = {
  bmr: number;
  tdee: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  weeklyKgChange: number;
  caloriesDelta: number;
  paceLabel: "slow" | "moderate" | "fast" | "aggressive" | "unhealthy";
  referenceWeightKg: number;     // weight used for protein calc (LBM proxy)
  proteinPerKg: number;          // realised g/kg used (for transparency)
};

const ACTIVITY_MULTIPLIER: Record<GoalSurvey["activityLevel"], number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

// Rough lean-body-mass multiplier by self-described body type. We can't
// measure body fat from a survey, so this is a coarse proxy used only when
// the user is heavier than a healthy BMI — to avoid asking them to eat
// protein for fat tissue they don't actually need to feed.
const LBM_FRACTION: Record<GoalSurvey["bodyType"], number> = {
  thin: 0.85,
  average: 0.78,
  athletic: 0.85,
  heavy: 0.65,
};

export function computeBaseline(s: GoalSurvey): Baseline {
  // Mifflin-St Jeor BMR.
  const bmrMale =   10 * s.weightKg + 6.25 * s.heightCm - 5 * s.age + 5;
  const bmrFemale = 10 * s.weightKg + 6.25 * s.heightCm - 5 * s.age - 161;
  const bmr = s.sex === "female" ? bmrFemale : s.sex === "male" ? bmrMale : (bmrMale + bmrFemale) / 2;

  const tdee = bmr * ACTIVITY_MULTIPLIER[s.activityLevel];

  const targetDeltaKg = s.targetWeightKg - s.weightKg;
  const weeklyKgChange = s.targetTimeWeeks > 0 ? targetDeltaKg / s.targetTimeWeeks : 0;
  // 1 kg of body weight ≈ 7700 kcal energy.
  const idealDailyDelta = (weeklyKgChange * 7700) / 7;

  // Sanity-clamp the daily delta so we don't give absurd advice.
  const minCalories = Math.max(1200, bmr * 1.05); // never below 1.05× BMR
  const clampedCalories = Math.max(minCalories, Math.min(tdee + 700, tdee + idealDailyDelta));

  const calories = Math.round(clampedCalories);
  const caloriesDelta = Math.round(calories - tdee);

  // ── Protein ──────────────────────────────────────────────────────────
  // Key fix: don't scale protein off raw current weight when the user is
  // carrying a lot of fat or losing weight — that gives infeasible targets
  // (e.g. a 120kg person being asked to eat 200g+ of protein/day).
  //
  // Reference weight rules:
  //   - lose goal:           ref = max(target_weight, lean_body_mass_estimate)
  //   - heavy body type:     ref = max(lbm_estimate, target_weight, 60)
  //   - everyone else:       ref = current_weight
  const heightM = s.heightCm / 100;
  const healthyMaxKg = 25 * heightM * heightM; // top of healthy BMI band
  const lbmEstimate = s.weightKg * LBM_FRACTION[s.bodyType];

  let referenceWeightKg = s.weightKg;
  if (s.goalType === "lose") {
    // Aim somewhere between the user's target and their estimated LBM,
    // never higher than current weight.
    referenceWeightKg = Math.min(
      s.weightKg,
      Math.max(s.targetWeightKg, lbmEstimate, 50),
    );
  } else if (s.bodyType === "heavy" && s.weightKg > healthyMaxKg) {
    referenceWeightKg = Math.min(
      s.weightKg,
      Math.max(healthyMaxKg, lbmEstimate, 50),
    );
  } else if (s.goalType === "gain") {
    // For gain, lean toward target so we feed muscle growth, but don't
    // run away from current weight.
    referenceWeightKg = (s.weightKg + Math.max(s.weightKg, s.targetWeightKg)) / 2;
  }

  // Targets are deliberately on the lower end of the literature ranges —
  // most people find 1.0-1.3 g/kg sustainable; anything higher tends to
  // mean force-feeding shakes and resenting the plan within a week.
  let proteinPerKg = 1.0;                              // baseline maintenance
  if (s.goalType === "lose")   proteinPerKg = 1.2;     // preserve muscle in deficit
  if (s.goalType === "gain")   proteinPerKg = 1.2;     // build muscle in surplus
  if (s.goalType === "recomp") proteinPerKg = 1.3;     // slightly higher for recomp

  // Activity tweaks.
  if (s.activityLevel === "sedentary")    proteinPerKg -= 0.15;
  if (s.activityLevel === "very_active")  proteinPerKg += 0.1;

  // Training-type tweaks (lifters need more, pure cardio less).
  if (s.trainingType === "resistance") proteinPerKg += 0.1;
  if (s.trainingType === "mixed")      proteinPerKg += 0.1;
  if (s.trainingType === "sport")      proteinPerKg += 0.05;
  if (s.trainingType === "none")       proteinPerKg -= 0.1;

  // Body-type tweaks.
  if (s.bodyType === "athletic") proteinPerKg += 0.05;

  // Diet tweaks: harder to stack high-quality plant protein.
  if (s.dietPreference === "vegetarian" || s.isVeg) proteinPerKg -= 0.05;
  if (s.dietPreference === "vegan")                 proteinPerKg -= 0.1;

  // Hard floor (RDA) and ceiling. ~1.4 g/kg is plenty for the vast majority
  // of people and stays eatable in normal meals.
  proteinPerKg = Math.max(0.8, Math.min(1.4, proteinPerKg));

  // Final daily protein target — capped at 150g.
  const protein = Math.max(45, Math.min(150, Math.round(referenceWeightKg * proteinPerKg)));

  // ── Fat & carbs ──────────────────────────────────────────────────────
  // Fat: ~28% of total calories (vegetarians/vegans often get more from
  // nuts/dairy/oils → 30%). Diabetes → push toward higher fat / lower carbs.
  let fatPct = (s.dietPreference === "vegetarian" || s.dietPreference === "vegan" || s.isVeg) ? 0.30 : 0.28;
  if (s.healthConditions?.includes("diabetes")) fatPct = 0.33;
  const fat = Math.round((calories * fatPct) / 9);

  const proteinCal = protein * 4;
  const fatCal = fat * 9;
  const carbsCal = Math.max(0, calories - proteinCal - fatCal);
  const carbs = Math.round(carbsCal / 4);

  // Pace label.
  const absWeekly = Math.abs(weeklyKgChange);
  let paceLabel: Baseline["paceLabel"];
  if (absWeekly <= 0.25) paceLabel = "slow";
  else if (absWeekly <= 0.5) paceLabel = "moderate";
  else if (absWeekly <= 0.85) paceLabel = "fast";
  else if (absWeekly <= 1.2) paceLabel = "aggressive";
  else paceLabel = "unhealthy";

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    calories, protein, carbs, fat,
    weeklyKgChange: Math.round(weeklyKgChange * 100) / 100,
    caloriesDelta,
    paceLabel,
    referenceWeightKg: Math.round(referenceWeightKg * 10) / 10,
    proteinPerKg: Math.round(proteinPerKg * 100) / 100,
  };
}

export function paceWarning(s: GoalSurvey, b: Baseline): string | null {
  const absWeekly = Math.abs(b.weeklyKgChange);
  if (b.paceLabel === "unhealthy") {
    return `Your target works out to ${b.weeklyKgChange.toFixed(2)} kg/week, which is faster than what most experts consider safe. Consider a longer timeframe to protect lean mass and energy levels.`;
  }
  if (b.paceLabel === "aggressive" && s.goalType === "lose") {
    return `Losing about ${absWeekly.toFixed(2)} kg/week is on the aggressive side. It can work short-term but may impact training quality and hunger; track how you feel in week 2.`;
  }
  if (b.paceLabel === "aggressive" && s.goalType === "gain") {
    return `Gaining ${absWeekly.toFixed(2)} kg/week likely means meaningful fat gain alongside muscle. A leaner pace (~0.25–0.5 kg/week) is often better.`;
  }
  return null;
}
