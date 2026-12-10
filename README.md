<!-- README crafted with an animated SVG kit: pure SVG + CSS, no JavaScript, so it renders on GitHub. -->
<div align="center">

<a href="https://manupoonia78.github.io/#fiveplate"><img src=".github/assets/banner.svg" width="100%" alt="fiveplate: A live feed of your body. Meals + blood panels → one predictive model."></a>

<br>

  <a href="https://fiveplate.com"><img src=".github/assets/btn-live.svg" height="48" alt="Open fiveplate.com"></a>
  <a href="https://github.com/manupoonia78/fiveplate-mobile"><img src=".github/assets/btn-mobile.svg" height="48" alt="iOS & Android app"></a>
  <a href="#-quick-start"><img src=".github/assets/btn-start.svg" height="48" alt="Run it locally"></a>

<br><br>

<img src="https://img.shields.io/github/languages/top/manupoonia78/fiveplate?style=flat-square&color=34D399&labelColor=0B1118" alt="Top language">
<img src="https://img.shields.io/github/last-commit/manupoonia78/fiveplate?style=flat-square&color=34D399&labelColor=0B1118" alt="Last commit">
<img src="https://img.shields.io/github/stars/manupoonia78/fiveplate?style=flat-square&color=34D399&labelColor=0B1118" alt="Stars">
<img src="https://img.shields.io/github/license/manupoonia78/fiveplate?style=flat-square&color=34D399&labelColor=0B1118" alt="License">

</div>

<h3 align="center">Snap a meal. Upload a blood panel. See what one does to the other.</h3>

<p align="center">
Most food trackers stop at <i>"you ate 2,140 kcal."</i> fiveplate treats the meal log as the input to something more useful:<br>
a <b>Body</b> console where intake, hydration and blood work feed one model, and patterns get flagged <i>before</i> they become problems.
</p>

<table align="center">
<tr>
<td align="center" width="25%">📸<br><b>Log in seconds</b><br><sub>Photo, text or a one-tap coffee. Gemini returns macros, fiber, sodium and micros.</sub></td>
<td align="center" width="25%">🩸<br><b>Read your labs</b><br><sub>Upload a PDF or photo of a blood report. It becomes tracked biomarkers.</sub></td>
<td align="center" width="25%">🧠<br><b>Connect the dots</b><br><sub>Rules join 7 days of intake to your panel history: <i>fiber ↓, LDL ↑</i>.</sub></td>
<td align="center" width="25%">🎯<br><b>One number</b><br><sub>Body Score 0–100, five transparent components you can read.</sub></td>
</tr>
</table>

> [!NOTE]
> **Live in production** at [fiveplate.com](https://fiveplate.com), with a native [iOS & Android client](https://github.com/manupoonia78/fiveplate-mobile) on the same API. Fork it, run it, or borrow any piece.

> [!IMPORTANT]
> **Not medical advice.** fiveplate surfaces patterns in *your own* data. It is not a diagnostic tool and doesn't replace a doctor.

## 🧭 How it works

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#0B1118','primaryTextColor':'#F0F6FC','primaryBorderColor':'#34D399','secondaryColor':'#111A24','tertiaryColor':'#0B1118','lineColor':'#22D3EE','textColor':'#8B949E','fontFamily':'ui-monospace,SFMono-Regular,Menlo,monospace','fontSize':'14px','clusterBkg':'#0B111800','clusterBorder':'#34D399','edgeLabelBackground':'#0B1118'}}}%%
flowchart LR
  subgraph IN[" Inputs "]
    P["📸 Meal photo / text"]
    C["☕ Coffee · 🍷 Drinks · 💧 Water"]
    L["🩸 Blood report PDF"]
  end
  subgraph AI[" Gemini layer "]
    CL{"classify<br/>capture"}
    AN["analyze<br/>meal · coffee · alcohol"]
    PR["parse<br/>biomarkers"]
  end
  subgraph CORE[" Deterministic core "]
    D[("Dish cache<br/>vector match")]
    I["7-day intake"]
    R["Correlation<br/>rules"]
    S["Body Score"]
  end
  P --> CL --> AN
  C --> AN
  AN <--> D
  AN --> I
  L --> PR --> R
  I --> R --> S
  R --> B["🫀 Body console"]
  S --> B
  I --> F["👥 Feed · streaks · competitions"]
```

The LLM writes the prose; **plain TypeScript decides the verdict.** Every correlation and every point of the Body Score comes from greppable rules in [`src/lib/insights`](src/lib/insights), so *"why did my score move?"* always has an answer.

## ✨ Features

<details open>
<summary><b>📸 Logging</b>: photo → analysis → confirm → post</summary>
<br>

- **Auto-classification** decides whether a capture is a meal, a coffee or a drink, then routes it to a dedicated analyzer.
- **Text logging**: "2 rotis, dal, a bowl of curd".
- **Dish cache**: vector-matched (`gemini-embedding-001`) known dishes, seeded with ~200 hand-checked entries, so common dishes resolve instantly and consistently.
- **Restaurant picker** via Google Places, **water tracking**, streaks and a 12-week heatmap.
- Client-side image compression (HEIC supported) before upload.

</details>

<details>
<summary><b>🫀 Body</b>: the predictive layer</summary>
<br>

- `/body` console: a figure with biomarker nodes (caffeine, sodium, protein, energy, fiber, bloodwork), each with a plain-language explanation.
- **Blood panels**: upload, parse, review and track markers across panels.
- **Correlation engine v1**: inspectable rules for fiber↔LDL, sugar↔HbA1c, carbs↔triglycerides, sustained sodium, protein adherence, hemoglobin↔iron, vitamin D, plus "wins" when things improve.
- **Body Score**: five equally weighted components (fiber consistency, protein adherence, hydration, lipid panel, logging consistency). Weights live in [`bodyScore.ts`](src/lib/insights/bodyScore.ts).
- **Daily AI insight**: a blunt, correlation-aware read on your week. **Goal planning** turns a survey into calorie and macro targets.

</details>

<details>
<summary><b>👥 Social</b>: so logging doesn't feel like homework</summary>
<br>

- Public and Following feeds (cursor pagination, 30s Redis cache on the public first page).
- Likes, comments, saves, follows, in-app notifications and optional APNs push.
- Explore by dish or by place. Report, block and moderation built in.
- **Competitions**: calories, protein, carbs, fat, meal count or a custom metric; public, city, friends or invite-only; live leaderboards.

| Action | Points | | Action | Points |
|---|---:|---|---|---:|
| Log a meal | **+10** | | Join a competition | **+5** |
| Get a like | **+2** | | 7-day streak | **+25** |
| Get a comment | **+3** | | 30-day streak | **+100** |

</details>

<details>
<summary><b>🔐 Auth</b>: web and mobile from one backend</summary>
<br>

- Email + password (bcrypt) with JWT sessions (`jose`) tracked in Redis for instant revocation.
- Google Sign-In (web OAuth and native ID tokens) and Sign in with Apple.
- Cookie sessions on the web; bearer tokens and `/auth/refresh` for mobile. `/api/v1/*` is a versioned alias so web and mobile can evolve separately.

</details>

## 🧱 Architecture

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#0B1118','primaryTextColor':'#F0F6FC','primaryBorderColor':'#34D399','secondaryColor':'#111A24','tertiaryColor':'#0B1118','lineColor':'#22D3EE','textColor':'#8B949E','fontFamily':'ui-monospace,SFMono-Regular,Menlo,monospace','fontSize':'14px','clusterBkg':'#0B111800','clusterBorder':'#34D399','edgeLabelBackground':'#0B1118'}}}%%
flowchart TB
  W["🌐 Next.js 14 web<br/>App Router · RSC"] --> API
  M["📱 Flutter app<br/>/api/v1 · bearer JWT"] --> API
  API["Route handlers<br/>zod-validated"] --> PG[("Postgres<br/>Prisma · 18 models")]
  API --> RD[("Redis<br/>sessions · rate limits · caches")]
  API --> G["Gemini<br/>AI Studio or Vertex"]
  API --> R2[("Cloudflare R2<br/>presigned uploads")]
  API --> APNS["APNs push"]
```

| Concern | Choice |
|---|---|
| Framework | Next.js 14 (App Router, server components), React 18, TypeScript |
| Data | Postgres + Prisma (18 models, versioned migrations) · Redis (`ioredis`) |
| AI | Gemini (`gemini-3.5-flash`) via AI Studio **or** Vertex AI, with a mock fallback when no key is set |
| Storage · Push | Cloudflare R2 (S3 API) · APNs direct, no Firebase |
| UI | Tailwind CSS, "clinical luminescence" design system (Space Grotesk + IBM Plex Mono, dark and light) |
| Hosting | Vercel |

## 🚀 Quick start

You need **Node 20+**, **Docker** (for Postgres + Redis) and optionally a [Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/manupoonia78/fiveplate.git && cd fiveplate
npm install
docker compose up -d          # Postgres 16 + Redis 7
cp .env.example .env          # defaults work with docker-compose
npx prisma migrate deploy
npm run db:seed               # sample data (optional)
npm run dev                   # → http://localhost:3000
```

> [!TIP]
> **No Gemini key?** Everything still runs. Food analysis, blood-report parsing and goal narratives return realistic mock results, so you can click through every flow end to end.

<details>
<summary><b>⚙️ Configuration</b>: every environment variable</summary>
<br>

Each one is documented inline in [`.env.example`](.env.example).

| Variable | Needed for |
|---|---|
| `DATABASE_URL`, `DIRECT_URL` | **Required.** Postgres (pooled + direct) |
| `JWT_SECRET` | **Required.** Session signing |
| `REDIS_URL` | Recommended. The app degrades gracefully without it |
| `NEXT_PUBLIC_SITE_URL` | OAuth redirects and absolute URLs |
| `GEMINI_API_KEY` | Real AI analysis (otherwise mocks) |
| `VERTEX_AI_ENABLED`, `GOOGLE_CLOUD_PROJECT`, `VERTEX_AI_LOCATION`, `GOOGLE_APPLICATION_CREDENTIALS` | Use Vertex AI instead of an AI Studio key |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_ID` | Google Sign-In |
| `GOOGLE_PLACES_API_KEY` | Restaurant picker |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` | Image storage in production |
| `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID`, `APNS_PRIVATE_KEY` | iOS push notifications |
| `FOOD_MATCHING_ENABLED` | Feature flag for the dish-cache matcher |

Secrets never live in the repo; `.env` is gitignored.

</details>

<details>
<summary><b>☁️ Deploying to Vercel</b></summary>
<br>

1. Import the repo into Vercel ([`vercel.json`](vercel.json) sets per-route memory and timeouts).
2. Add the environment variables above. At minimum: `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`.
3. Deploy. `npm run build` runs `prisma generate` → `prisma migrate deploy` → `next build`.

Good serverless pairings: **Neon** or **Supabase** for Postgres, **Upstash** for Redis, **Cloudflare R2** for images.

**Google Sign-In:** create an OAuth client (Web application) in the [Google Cloud console](https://console.cloud.google.com/apis/credentials) with redirect URI `https://<your-domain>/api/auth/google/callback`, then set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

</details>

<details>
<summary><b>🗂️ Project structure</b></summary>
<br>

```
prisma/              schema.prisma · migrations/ · seed.ts
scripts/             seed-curated-dishes.ts (~200 hand-checked dishes)
src/app/             landing · (auth) · (app): feed, log, body, explore, goals,
                     competitions, leaderboard, meal/[id], u/[username], settings
src/app/api/         auth · meals · labs · feed · users · competitions · leaderboard
                     explore · places · water · devices · notifications · reports · upload
src/lib/ai/          Gemini client (AI Studio | Vertex) · analyzers · blood-report parser
src/lib/insights/    correlation engine · Body Score · intake · hydration · advisories
src/lib/             auth · socialAuth · ratelimit · redis · upload · streak · points
src/components/      MealCard · Nav · NutritionPanel · body/BodyMap · landing/
```

</details>

<details>
<summary><b>🛠️ Engineering notes</b></summary>
<br>

- **Redis is optional.** Every call goes through a safe wrapper. If Redis is down, reads fall through to Postgres and the JWT alone authorizes.
- **One AI client, two backends.** [`genaiClient.ts`](src/lib/ai/genaiClient.ts) exposes the AI Studio interface and, with `VERTEX_AI_ENABLED=true`, routes the same calls through Vertex REST.
- **Mocks without a key, real errors with one.** No credentials gives demo data. With credentials, failures surface instead of being masked.
- **Rate limits.** AI analysis per user per day; login per IP per minute.

</details>

## 🤝 Contributing

Issues and pull requests are welcome. For anything large, open an issue first. Please run `npx tsc --noEmit` and `npm run lint` before submitting.

**License:** [MIT](LICENSE). Use it, fork it, ship it.

---

<div align="center">

<a href="https://manupoonia78.github.io/"><img src=".github/assets/btn-portfolio.svg" height="48" alt="Interactive portfolio"></a>
<a href="https://github.com/manupoonia78"><img src=".github/assets/btn-more.svg" height="48" alt="More projects"></a>

<sub>Made by <a href="https://github.com/manupoonia78">Manu</a>. Explore every project in the <a href="https://manupoonia78.github.io/">interactive portfolio</a>.</sub>

</div>
