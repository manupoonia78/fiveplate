# Mobile Parity Context — fiveplate web → Flutter

*Written 2026-07-26, after the predictive-rebrand window + the polish window that followed it.
Purpose: when we restart work on the Flutter app (`../fiveplate-mobile`), this is the single
document with everything the mobile build needs to catch up to the web app — features,
API contracts, design language, and the agent-orchestration story.*

---

## 1. The thesis (what the app IS now)

fiveplate is sold as a **predictive health platform** — "a live feed of your body" — not a
macro tracker. Meals (+ coffee), blood panels, and (later) wearable data feed one model that
flags problems before they show up in a doctor's office. The macro tracker is the data-entry
surface; the Body tab is the product.

Narrative framing: **five agents orbit every plate** — Orchestrator, Logger, Physician,
Forecaster, Feed (matching the five dots in the logo). Agents are product narrative; the
backend is Gemini calls + deterministic rule engines. In-app copy attributes features to
agents ("Physician agent" explanations on Body nodes, "Logger agent" on data streams).

## 2. Design system ("clinical luminescence") — mobile must match

- **Brand primary:** `pulse` token, emerald→cyan gradient (`#34D399 → #22D3EE`).
- **Themes:** graphite console dark / porcelain light. Constant graphite slabs (`#0B0F12`)
  are used in BOTH themes for "console" surfaces (Body figure, Body Score hero, profile banner).
- **Type:** Space Grotesk for display, IBM Plex Mono for readouts/labels
  (`font-mono text-[10px] uppercase tracking-[0.2em]` label style = "readout-label").
- **Data-channel colors kept from v1:** amber = energy/calories/streaks, forest = protein,
  terra = carbs/risk, plum = fat/sleep. Coffee/Brews screens keep their warm brown palette.
- **Logo:** brown plate-orbit PNGs in `src/logo/` (exactly 3 files now: `fiveplate-icon.png`,
  `fiveplate-mark-light.png`, `fiveplate-mark-dark.png` — woodmarks were deleted).
  Mobile should bundle the same three.
- **Motion vocabulary** (established in the plan questionnaire redesign, reuse everywhere):
  step slide-in (280–320ms, `cubic-bezier(0.22,1,0.36,1)`), staggered card entrances
  (~60ms/item), selection "pop" (scale 1 → 0.965 → 1), springy check-in badges,
  count-up numbers on reveals, auto-advance ~420ms after single-choice selection,
  haptic tick on selection (mobile: use real haptics — web fakes it with `navigator.vibrate`).

## 3. What exists on web that mobile must mirror

### Body tab (the flagship — replaces Compete in the tab bar)
- `/body` → `src/components/body/BodyMap.tsx`: holographic figure, six nodes
  (caffeine, sodium, protein, energy, fiber live; bloodwork live once a panel exists;
  wearable dormant). Node detail card with "Physician agent" explanation + progress bar.
  "Data streams" list (Meals / Coffee / Wearable / Bloodwork with live/dormant states).
- **Body Score** (NEW this window) → `src/components/body/BodyScoreCard.tsx` +
  `GET /api/users/me/body`. One 0–100 number, four equal-weight components:
  fiber consistency, protein adherence, lipid panel (neutral prior 70 until first panel →
  `provisional: true`), logging consistency. Animated ring gauge + expandable breakdown.
  Response shape:
  ```json
  { "bodyScore": { "score": 74, "label": "Solid", "provisional": false,
      "components": [{ "key": "fiber", "label": "...", "score": 60, "weight": 0.25, "note": "..." }] },
    "correlations": [ { "id": "fiber-ldl", "severity": "flag|watch|info",
        "title": "...", "detail": "...", "metric": {"label":"...","value":"..."}, "basis": "intake+panel" } ],
    "generatedAt": "ISO" }
  ```
- **Correlation engine v1** (NEW) → `src/lib/insights/correlations.ts`. 8 hand-written rules
  joining the 7-day intake window against BloodPanel history: fiber↓+LDL↑, sugar↑+HbA1c,
  carbs↑+triglycerides, sustained sodium, protein adherence vs plan, low hemoglobin on
  plant-heavy week, low vitamin D, and a positive fiber↑+LDL↓ reinforcement rule.
  Rendered as the "Patterns" card on /body. Findings are also injected into the
  DailyInsight Gemini prompt (`correlations` field on `InsightInput`) so the coach cites
  real bloodwork. Deterministic + Redis-cached per day (`body:<userId>:<yyyy-mm-dd>`,
  TTL 30h) — daily-stable "nightly job" semantics without cron infra. A Vercel cron can
  later warm the same key.
- **Labs**: `/body/labs` upload + history. `GET/POST /api/labs`, `DELETE /api/labs/[id]`.
  Gemini parses PDF/photo → BloodPanel + BloodMarker rows (canonical keys: ldl, hdl,
  triglycerides, total_cholesterol, hba1c, hemoglobin, platelets, vitamin_d, vitamin_b12,
  iron, ferritin, tsh, …). POST now also busts the day's `body:` and `insight:` caches.
- **DailyInsight**: `GET /api/users/me/insight` — savage-coach daily reading, cached per
  day (`insight:<userId>:<date>`). Lives on /body, not the profile.

### Feed
- `GET /api/feed?filter=all|following|competitions&cursor=` — web now has an
  **Everyone / Following segmented toggle** (sticky under TodayStrip). Mobile should add
  the same two tabs (+ per-tab empty states).
- **TodayStrip** on top of feed: user's own day (ring gauges vs goals + streak).
- **MealCard source chip** (NEW rule): every post shows its data source in the top-right —
  `✦ AI · high|medium|low` (emerald) when AI-analyzed, `✎ manual` otherwise. Same chip on
  photo and no-photo cards, and on the meal detail page. Never show a bare card without it.
- Pull-to-refresh, cursor pagination, like/save optimistic toggles.

### Privacy rules (enforce identically on mobile)
- Nutrition **share/export is owner-only**: the share button (Strava-style transparent
  1080×1920 story overlays: Bold / Ring / Minimal / Receipt) renders ONLY on your own
  profile. Viewing another user's aggregate nutrition panel is fine; exporting it is not.
- Goals/plan targets are owner-only (API nulls them for other viewers).
- Blood panels are strictly owner-only.

### Plan questionnaire ("Build with AI") — redesigned this window
9 steps, same API (`POST /api/goals/plan` → preview, `POST /api/goals/save`).
The UI is now the motion-language showcase (see §2): auto-advancing single-choice steps,
activity "equalizer bars", stepper number inputs (±), gradient-fill sliders with pop-in
value, live pace gauge on the target step, 5-phase "building your plan" sequence
(Reading profile → BMR/TDEE → calorie line → macro split → Coach agent writing), count-up
macro reveal. Flutter: implicit animations + Hero transitions + HapticFeedback map 1:1.

### Everything else already in the mobile contract
Auth (bearer + refresh rotation), `/api/v1/*` alias, `/api/upload/sign` presigned R2
uploads — see prior handoff; unchanged. **Gotcha (updated 2026-08-13):** `GOOGLE_PLACES_API_KEY`
IS set in Vercel prod now, but it carries an **iOS app** application-restriction, so every
server-side call came back `403 API_KEY_IOS_APP_BLOCKED` and the picker looked empty. Fix the
restriction in the Google Cloud console (Application restrictions → None, API restrictions →
Places API New); until then `/api/places/search` falls back to a service-account OAuth token.
The key is still absent from local `.env`, where the same OAuth fallback covers it.

## 4. Agent orchestration — what "different agents fire" means concretely

Current mechanical truth (so mobile copy matches reality):

| Agent (narrative) | Actually fires when | Implementation |
|---|---|---|
| Logger | meal/coffee photo analyzed | `POST /api/meals/analyze`, `/api/meals/analyze-coffee` (Gemini vision) |
| Physician | blood panel uploaded; Body node details | `POST /api/labs` → `parseBloodReport.ts`; marker notes + node copy |
| Forecaster | daily insight + correlation engine + Body Score | `/api/users/me/insight`, `/api/users/me/body` (rules + Gemini) |
| Coach | plan generation | `POST /api/goals/plan` (`goalNarrative.ts`) |
| Orchestrator / Feed | narrative only for now | feed route is plain queries |

**Missing orchestration (backlog, both platforms):**
1. A real scheduler: Vercel cron (`vercel.json` `crons`) hitting a `/api/cron/*` route with a
   `CRON_SECRET` to warm `insight:` and `body:` caches nightly — turns "computed on first
   open" into true "ready when you wake up", and is the hook for push notifications.
2. Event fan-out: panel upload should trigger correlation re-eval + a notification
   ("Physician agent read your panel — 2 markers flagged"). Cache-bust on upload (done)
   is step one; notification is not built.
3. Wearable ingestion (mobile-first!): HealthKit/Health Connect → sleep, burn, HR →
   unlocks the dormant Body nodes and true energy balance. This is the mobile app's
   unique contribution — web cannot do it.
4. Body Score as competition metric: schema has `CompetitionType` enum — adding
   `BODY_SCORE` + scoring in `src/lib/competitions.ts` makes competitions health-positive.
   Not implemented yet; do it backend-first so both clients get it.

## 5. Mobile catch-up checklist (ordered)

1. Rebrand: pulse tokens, Space Grotesk/Plex Mono, graphite slabs, new logo PNGs.
2. Tab bar: Feed · Explore · Log(+) · **Body** · Profile (Compete lives inside Explore).
3. Body tab: BodyMap figure + node details, Body Score card, Patterns list, DailyInsight,
   Labs upload/history (all APIs above exist under `/api/v1/*`).
4. Feed: Everyone/Following toggle, TodayStrip, source chips on cards.
5. Profile: identity-console header, heatmap, owner-only share overlay + goals panel.
6. Plan questionnaire with the motion language (Flutter animations + real haptics).
7. HealthKit/Health Connect ingestion (new backend endpoint needed — design it as
   `POST /api/health/sync` batched samples; doesn't exist yet).
8. Fix the `GOOGLE_PLACES_API_KEY` application restriction (it's an iOS-restricted key being
   used server-side — see §3), or leave it on the OAuth fallback.

## 6. Key file map (web, for reference while porting)

```
src/components/body/BodyMap.tsx        — figure + nodes + streams
src/components/body/BodyScoreCard.tsx  — score hero + patterns
src/lib/insights/{intake,correlations,bodyScore}.ts — the engine (pure, portable logic)
src/app/api/users/me/body/route.ts     — score+correlations endpoint
src/app/api/users/me/insight/route.ts  — daily insight (now correlation-aware)
src/lib/ai/{dailyInsight,parseBloodReport,goalNarrative,analyzeFood}.ts
src/app/(app)/goals/plan/page.tsx      — questionnaire v2 (motion reference)
src/app/(app)/feed/FeedClient.tsx      — feed tabs + pull-to-refresh
src/components/{MealCard,NutritionPanel,ShareOverlayModal,TodayStrip,DailyInsight}.tsx
prisma/schema.prisma                   — BloodPanel/BloodMarker, MealLog (kind MEAL|COFFEE)
```
