# fiveplate

**Snap. Analyze. Share. Compete.** — AI-powered meal logging meets social competition.

A complete Next.js 14 app: landing page, auth (sign up / sign in), AI meal analysis (Gemini 2.5 Flash), social feed, follows, likes, comments, saves, streaks, points, leaderboards, and city-wide competitions. Postgres via Prisma, Redis for sessions / rate-limiting / feed cache, Tailwind UI.

---

## Quick start

```bash
# 1. Install deps
npm install

# 2. Start Postgres + Redis (Docker)
docker compose up -d

# 3. Configure env
cp .env.example .env
# (optionally add GEMINI_API_KEY for real food analysis — otherwise app uses a mock)

# 4. Push schema to DB
npm run db:push

# 5. Run dev server
npm run dev
```

Open <http://localhost:3000>.

> **No Gemini key?** The app still works — `analyzeFood` returns a plausible mock plate so the full flow is demoable.

---

## Stack

| Concern        | Choice                                           |
| -------------- | ------------------------------------------------ |
| Framework      | Next.js 14 (App Router, server components)       |
| DB             | Postgres + Prisma                                |
| Cache / queue  | Redis (ioredis) — sessions, rate-limit, feed cache |
| Auth           | bcrypt + JWT (jose) in httpOnly cookie, sessions tracked in Redis. Google Sign-In via OAuth 2.0. |
| AI             | Gemini 2.5 Flash (`@google/generative-ai`) with mock fallback |
| Styling        | Tailwind CSS                                     |
| Image storage  | Local `/public/uploads` (swap for S3/Supabase Storage in prod) |

---

## Features

### Personal logging
- 3-step flow: snap → AI analyze → confirm/edit → post
- Gemini 2.5 Flash extracts calories, protein, carbs, fat, fiber, sugar, sodium, ingredients
- Daily rate-limit: 20 analyses/user/day (per spec §9)
- Client-side image compression before upload
- Streaks (current + longest), GitHub-style 12-week heatmap

### Social
- Public feed with pagination + 30s Redis cache on the public first page
- Filter: All / Following / Competitions
- Like, comment, save (bookmark)
- Follow / unfollow other users

### Competitions
- Types: CALORIES, PROTEIN, CARBS, FAT, MEAL_COUNT, CUSTOM_METRIC
- Scopes: PUBLIC / CITY / FRIENDS / INVITED
- Tag a meal to a competition → score auto-recomputes
- Live leaderboard (Postgres + Redis sorted set mirror)

### Gamification (per spec §6)
| Action            | Points |
| ----------------- | ------ |
| Log meal          | +10    |
| Get like          | +2     |
| Get comment       | +3     |
| Join competition  | +5     |
| 7-day streak      | +25    |
| 30-day streak     | +100   |

Points are tracked per-week (resets weekly) and all-time. Both reflected on the leaderboard.

---

## Project structure

```
prisma/schema.prisma          # Full DB schema (User, MealLog, Competition, ...)
src/
  app/
    page.tsx                  # Landing page
    (auth)/                   # /signup, /login
    (app)/                    # Authenticated routes (auto-redirect)
      feed/                   # Social feed
      log/                    # 3-step meal logging
      competitions/           # Hub + detail + new
      u/[username]/           # Profile + heatmap
      meal/[id]/              # Meal detail + comments
      leaderboard/            # Weekly / all-time / city filter
    api/
      auth/                   # signup, login, logout, me
      meals/                  # POST /, GET /:id, like, comments, save, analyze
      feed/                   # paginated feed (cached)
      users/[username]/       # profile, follow toggle
      competitions/           # list, create, detail, join
      leaderboard/            # by scope or by competition
  lib/
    prisma.ts                 # singleton client
    redis.ts                  # ioredis with safe wrapper
    auth.ts                   # bcrypt + jose JWT cookie sessions
    ratelimit.ts              # Redis incr/expire
    points.ts                 # awardPoints + leaderboard zincrby
    streak.ts                 # bumpStreak + milestones
    competitions.ts           # recomputeScore + rerank
    ai/analyzeFood.ts         # Gemini call w/ mock fallback
    utils.ts                  # cn, timeAgo, image upload
  components/
    Nav.tsx                   # Top bar + bottom tab bar
    MealCard.tsx              # Feed card (like/comment/save)
```

---

## Notable engineering choices

- **Redis is optional but recommended.** `safeRedis()` wraps every call so the app degrades to direct-DB reads if Redis is offline.
- **Sessions are cookie + Redis.** JWT carries a session id; Redis holds the active id for instant revocation. If Redis is unreachable, JWT alone authorizes (graceful degradation).
- **Feed cache.** Only the public, no-cursor page is cached for 30s. Personalised filters skip the cache. Posting a meal invalidates `feed:public:p1`.
- **Rate-limits.**
  - Analyze: 20/user/day (per spec §9)
  - Login: 10/IP/min
- **AI fallback.** If `GEMINI_API_KEY` is unset or the call fails, `analyzeFood` returns a plausible mock so the demo flow never breaks.
- **Image storage** is deliberately local (`/public/uploads`) so the project runs zero-config. For production swap `saveUpload` for S3/Supabase Storage.

---

## Useful commands

```bash
npm run dev          # next dev
npm run build        # prisma generate && next build
npm run start        # next start
npm run db:push      # prisma db push (dev)
npm run db:migrate   # prisma migrate dev
npm run db:studio    # prisma studio (GUI)
```

---

## Deploy (Vercel)

1. Push to GitHub
2. Import to Vercel
3. Add env vars (`DATABASE_URL`, `DIRECT_URL`, `REDIS_URL`, `JWT_SECRET`, `GEMINI_API_KEY`)
4. Deploy

For serverless Redis use **Upstash** (`REDIS_URL=rediss://...`). For Postgres use **Neon** or **Supabase**.

For production image uploads, replace local file storage in `src/lib/utils.ts:saveUpload` with S3 / Supabase Storage and the `/public/uploads` strategy will no longer be needed.

---

## Google Sign-In (optional)

To enable "Continue with Google" on the login/signup pages:

1. Go to <https://console.cloud.google.com/apis/credentials>
2. **Create Credentials → OAuth client ID** → Application type: **Web application**
3. Add authorized redirect URI:
   - `http://localhost:3000/api/auth/google/callback` (dev)
   - `https://your-domain.com/api/auth/google/callback` (prod)
4. Copy the **Client ID** and **Client Secret** into `.env`:
   ```
   GOOGLE_CLIENT_ID="..."
   GOOGLE_CLIENT_SECRET="..."
   ```
5. Restart the dev server.

How it works:
- `GET /api/auth/google` → redirects to Google with a Redis-backed CSRF state token (10-min TTL).
- `GET /api/auth/google/callback` → validates state, exchanges the code for tokens, fetches the verified profile from `openidconnect.googleapis.com/v1/userinfo`, then either logs in (email match) or creates a new account with a derived username + the Google profile picture.
- New accounts get a randomized password (they can sign in via Google indefinitely; password-reset flow can be added later if needed).
- The standard session cookie is set, so Google users use the same auth pipeline (`getCurrentUser`, Redis revocation) as password users.
