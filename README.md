<div align="center">

# fiveplate

**A live feed of your body.**

Snap a meal. Upload a blood panel. fiveplate joins what you eat to what your labs say,<br/>
and flags patterns before they turn into problems.

[![Next.js 14](https://img.shields.io/badge/Next.js-14-black?logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Prisma](https://img.shields.io/badge/Prisma-Postgres-2D3748?logo=prisma)](https://www.prisma.io)
[![Gemini](https://img.shields.io/badge/AI-Gemini-8E75B2?logo=googlegemini&logoColor=white)](https://ai.google.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-34D399.svg)](LICENSE)

[**Live app → fiveplate.com**](https://fiveplate.com)

</div>

---

## What it is

Most food trackers stop at "you ate 2,140 kcal." fiveplate treats the meal log as the data-entry surface for something more useful: a **Body** console where intake, hydration and blood work feed one model.

- 📸 **Log by photo, text, or a quick coffee tap.** Gemini identifies the dish, estimates the serving, and returns calories, macros, fiber, sugar, sodium and micros.
- 🩸 **Upload a blood report** (PDF or photo). It's parsed into structured biomarkers with reference ranges and trends over time.
- 🧠 **A rule-based correlation engine** joins your last 7 days of intake against your panel history. For example, *fiber is low and LDL is rising*, or *sugar intake is high and HbA1c is creeping up*.
- 🎯 **Body Score**, a single 0–100 number with five transparent components you can read.
- 👥 **A social layer** (feed, follows, likes, comments, streaks, leaderboards, competitions) so logging doesn't feel like homework.

It's a complete, production-deployed full-stack app (web + a JSON API used by a Flutter mobile client). You can run it yourself, fork it, or borrow any piece.

> ⚕️ **Not medical advice.** fiveplate surfaces patterns in your own data. It is not a diagnostic tool and doesn't replace a doctor.

---

## Features

### Logging
- **Photo → analysis → confirm → post.** Auto-classification decides whether a capture is a meal, a coffee or a drink. Dedicated analyzers handle each.
- **Text logging** ("2 rotis, dal, a bowl of curd").
- **Coffee** and **alcohol** logs with their own flows.
- **Dish cache**: a vector-matched (`gemini-embedding-001`) cache of known dishes, seeded with ~200 hand-checked entries, so common dishes resolve instantly and consistently.
- **Restaurant picker** via Google Places (optional).
- **Water tracking**, streaks (current and longest), and a 12-week heatmap.
- Client-side image compression (HEIC supported) before upload.

### Body: the predictive layer
- `/body` console: a figure with biomarker nodes (caffeine, sodium, protein, energy, fiber, bloodwork), each with a plain-language explanation.
- **Blood panels**: upload, parse, review, and track markers across panels.
- **Correlation engine v1**: hand-written, inspectable rules (fiber↔LDL, sugar↔HbA1c, carbs↔triglycerides, sustained sodium, protein adherence, hemoglobin↔iron, vitamin D, and "wins" when things improve). No black box.
- **Body Score**: five equally weighted components (fiber consistency, protein adherence, hydration, lipid panel, logging consistency). The weights are explicit in [`bodyScore.ts`](src/lib/insights/bodyScore.ts).
- **Daily AI insight**: a blunt, correlation-aware read on your week.
- **Goal planning**: a survey turned into calorie and macro targets with a written rationale.

### Social
- Public and Following feeds (cursor pagination, 30s Redis cache on the public first page).
- Likes, comments, saves, follows, notifications (in-app plus optional APNs push).
- Explore by dish or by place.
- **Competitions**: calories, protein, carbs, fat, meal count or a custom metric. Scoped public, city, friends or invite-only, with live leaderboards.
- **Points**: log a meal +10, get a like +2, get a comment +3, join a competition +5, 7-day streak +25, 30-day streak +100. Tracked weekly and all-time.
- Safety: report and block, plus content moderation.

### Auth
- Email + password (bcrypt), JWT sessions (`jose`) tracked in Redis for instant revocation.
- Google Sign-In (web OAuth and native ID tokens), Sign in with Apple.
- Cookie sessions for web; bearer tokens and `/auth/refresh` for mobile.

---

## Stack

| Concern       | Choice |
| ------------- | ------ |
| Framework     | Next.js 14 (App Router, server components), React 18, TypeScript |
| Database      | Postgres + Prisma (18 models, versioned migrations) |
| Cache         | Redis (`ioredis`): sessions, rate limits, feed cache, leaderboards |
| AI            | Gemini (`gemini-3.5-flash`) via AI Studio **or** Vertex AI. Built-in mock fallback when no key is set |
| Images        | Cloudflare R2 (S3 API, presigned uploads), local disk fallback in dev |
| Push          | APNs direct (no Firebase) |
| Validation    | Zod |
| Styling       | Tailwind CSS. "Clinical luminescence" design system (Space Grotesk + IBM Plex Mono, dark and light themes) |
| Hosting       | Vercel |

---

## Quick start

**You need** Node 20+, Docker (for Postgres + Redis), and optionally a [Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/manupoonia78/fiveplate.git
cd fiveplate
npm install

# Postgres 16 + Redis 7
docker compose up -d

# Environment. The defaults work against the docker-compose services
cp .env.example .env

# Create the schema and (optionally) seed data
npx prisma migrate deploy
npm run db:seed            # sample data
npm run seed:dishes        # curated dish cache (needs a Gemini key for embeddings)

npm run dev
```

Open <http://localhost:3000>.

> **No Gemini key?** Everything still runs. Food analysis, blood-report parsing and goal narratives return realistic mock results, so you can click through every flow end to end.

---

## Configuration

Every variable is documented inline in [`.env.example`](.env.example). In short:

| Variable | Needed for |
| --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | **Required.** Postgres (pooled + direct, e.g. Neon/Supabase in prod) |
| `JWT_SECRET` | **Required.** Session signing. Use a long random string |
| `REDIS_URL` | Recommended. Sessions, rate limits, caches. The app degrades gracefully without it |
| `NEXT_PUBLIC_SITE_URL` | OAuth redirects and absolute URLs |
| `GEMINI_API_KEY` | Real AI analysis (otherwise mocks) |
| `VERTEX_AI_ENABLED`, `GOOGLE_CLOUD_PROJECT`, `VERTEX_AI_LOCATION`, `GOOGLE_APPLICATION_CREDENTIALS` | Use Vertex AI instead of an AI Studio key |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_ID` | Google Sign-In |
| `GOOGLE_PLACES_API_KEY` | Restaurant picker |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` | Image storage in production |
| `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID`, `APNS_PRIVATE_KEY` | iOS push notifications |
| `FOOD_MATCHING_ENABLED` | Feature flag for the dish-cache matcher |

Secrets never live in the repo. `.env` is gitignored.

---

## Project structure

```
prisma/
  schema.prisma            # User, MealLog, BloodPanel, BloodMarker, Dish, Competition, ...
  migrations/              # versioned SQL migrations
  seed.ts
scripts/
  seed-curated-dishes.ts   # ~200 hand-checked dishes → Dish cache
src/
  app/
    page.tsx               # landing page
    (auth)/                # login, signup
    (app)/                 # signed-in app: feed, log, body, explore, goals,
                           #   competitions, leaderboard, meal/[id], u/[username], settings
    api/                   # route handlers (also served at /api/v1/* for mobile)
      auth/  meals/  labs/  feed/  users/  competitions/  leaderboard/
      explore/  places/  water/  devices/  notifications/  reports/  upload/
    privacy/  terms/  support/
  lib/
    ai/                    # Gemini client (AI Studio | Vertex), analyzers, blood-report parser, insights
    insights/              # correlation engine, Body Score, intake, hydration, advisories
    food/                  # dish-cache lookup + embeddings
    push/                  # APNs sender
    auth.ts  socialAuth.ts  ratelimit.ts  redis.ts  upload.ts  streak.ts  points.ts  competitions.ts
  components/              # UI: MealCard, Nav, NutritionPanel, body/BodyMap, landing/, ...
```

---

## Engineering notes

- **Redis is optional.** Every call goes through a safe wrapper. If Redis is down, reads fall through to Postgres and the JWT alone authorizes.
- **One AI client, two backends.** [`genaiClient.ts`](src/lib/ai/genaiClient.ts) exposes the AI Studio interface and, with `VERTEX_AI_ENABLED=true`, routes the same calls through Vertex REST. Call sites don't change.
- **Mocks when there's no key, and real errors when there is one.** Without credentials you get demo data. With credentials, failures surface instead of being silently masked.
- **Deterministic where it matters.** The Body Score and correlations are plain TypeScript rules, so "why did my score move?" always has a greppable answer. The LLM writes the prose, not the verdict.
- **Rate limits.** AI analysis is capped per user per day, and login per IP per minute.
- **Versioned API.** `/api/v1/*` rewrites to the current handlers so the mobile app and web can evolve on separate schedules.

---

## Deploying

The repo is set up for Vercel (see [`vercel.json`](vercel.json) for per-route memory and timeouts):

1. Import the repo into Vercel.
2. Add the environment variables above (at minimum `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`; plus `REDIS_URL`, `GEMINI_API_KEY`, and the R2 vars for real use).
3. Deploy. `npm run build` runs `prisma generate`, `prisma migrate deploy`, then `next build`.

Good serverless pairings: **Neon** or **Supabase** for Postgres, **Upstash** for Redis, **Cloudflare R2** for images.

### Google Sign-In (optional)
Create an OAuth client (Web application) in the [Google Cloud console](https://console.cloud.google.com/apis/credentials) with the redirect URI `https://<your-domain>/api/auth/google/callback` (and `http://localhost:3000/...` for dev). Then set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

---

## Useful commands

```bash
npm run dev                 # dev server
npm run build               # prisma generate → migrate deploy → next build
npm run lint
npm run db:migrate:dev      # create a new migration
npm run db:studio           # Prisma Studio
npm run seed:dishes         # (re)seed the curated dish cache
```

---

## Contributing

Issues and pull requests are welcome. If you're planning something large, open an issue first so we can talk it through. Please run `npx tsc --noEmit` and `npm run lint` before submitting.

## License

[MIT](LICENSE). Use it, fork it, ship it.
