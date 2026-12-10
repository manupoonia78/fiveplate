import { cookies, headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { safeRedis, redis } from "./redis";
import { randomBytes } from "crypto";

// Web sessions use an httpOnly cookie holding a long-lived JWT. Mobile
// clients (Flutter) send `Authorization: Bearer <access>` and rotate
// short-lived access tokens via the refresh endpoint. Both paths land on
// the same `getSessionUserId` so every existing route handler transparently
// supports both auth styles.

const COOKIE = "fp_session";
const SESSION_TTL = 60 * 60 * 24 * 30;        // web cookie: 30 days
const ACCESS_TTL  = 60 * 60 * 24;             // mobile access: 24h — long
                                              // enough to cover a typical
                                              // user's daily open cadence
                                              // without hitting refresh on
                                              // every cold start.
const REFRESH_TTL = 60 * 60 * 24 * 60;        // mobile refresh: 60 days

function secret() {
  const s = process.env.JWT_SECRET || "dev-secret-change-me-please-32+chars";
  return new TextEncoder().encode(s);
}

export async function hashPassword(pw: string) { return bcrypt.hash(pw, 10); }
export async function verifyPassword(pw: string, hash: string) { return bcrypt.compare(pw, hash); }

// ── web cookie session ──────────────────────────────────────────────────

export async function createSession(userId: string) {
  const sid = randomBytes(24).toString("hex");
  const token = await new SignJWT({ uid: userId, sid })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL}s`)
    .sign(secret());

  await safeRedis(async (r) => {
    await r.set(`sess:${sid}`, userId, "EX", SESSION_TTL);
  }, undefined);

  cookies().set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL,
  });
  return token;
}

export async function destroySession() {
  const c = cookies().get(COOKIE);
  if (c?.value) {
    try {
      const { payload } = await jwtVerify(c.value, secret());
      const sid = (payload as any).sid as string | undefined;
      if (sid) await safeRedis(async (r) => r.del(`sess:${sid}`), 0);
    } catch {}
  }
  cookies().delete(COOKIE);
}

// ── mobile bearer tokens ────────────────────────────────────────────────

export async function issueTokens(userId: string) {
  const access = await new SignJWT({ uid: userId, typ: "access" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL}s`)
    .sign(secret());

  const rid = randomBytes(24).toString("hex");
  const refresh = await new SignJWT({ uid: userId, rid, typ: "refresh" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${REFRESH_TTL}s`)
    .sign(secret());

  // Track refresh token in Redis so we can revoke on logout / rotation.
  await safeRedis(async (r) => {
    await r.set(`refresh:${rid}`, userId, "EX", REFRESH_TTL);
  }, undefined);

  return { access, refresh, accessTtl: ACCESS_TTL, refreshTtl: REFRESH_TTL };
}

export async function verifyRefresh(token: string): Promise<{ userId: string; rid: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if ((payload as any).typ !== "refresh") return null;
    const uid = (payload as any).uid as string;
    const rid = (payload as any).rid as string;
    if (!uid || !rid) return null;
    // Redis acts as a REVOCATION list, not an allow-list. The JWT signature
    // is authoritative — we only reject if Redis has an explicit mismatched
    // value stored under this rid. Missing keys (null) and Redis outages
    // both mean "not revoked, allow". Previously we rejected on null, which
    // logged users out any time Redis was unconfigured, evicted the key, or
    // failed to persist it during issueTokens (safeRedis swallows errors).
    try {
      const stored = await redis.get(`refresh:${rid}`);
      if (stored != null && stored !== uid) return null;
    } catch { /* Redis down — accept signed token */ }
    return { userId: uid, rid };
  } catch { return null; }
}

export async function revokeRefresh(rid: string) {
  await safeRedis(async (r) => r.del(`refresh:${rid}`), 0);
}

async function verifyAccessHeader(): Promise<string | null> {
  const auth = headers().get("authorization") || headers().get("Authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  try {
    const { payload } = await jwtVerify(auth.slice(7), secret());
    // Accept access tokens and the long-lived web JWT (same secret, no typ).
    const typ = (payload as any).typ;
    if (typ && typ !== "access") return null;
    return ((payload as any).uid as string) || null;
  } catch { return null; }
}

// ── unified resolver — checks cookie THEN bearer ────────────────────────

export async function getSessionUserId(): Promise<string | null> {
  const c = cookies().get(COOKIE);
  if (c?.value) {
    try {
      const { payload } = await jwtVerify(c.value, secret());
      const uid = (payload as any).uid as string | undefined;
      const sid = (payload as any).sid as string | undefined;
      if (uid) {
        try {
          const stored = await redis.get(`sess:${sid}`);
          if (stored && stored !== uid) return null;
        } catch {}
        return uid;
      }
    } catch {}
  }
  return verifyAccessHeader();
}

export async function getCurrentUser() {
  const uid = await getSessionUserId();
  if (!uid) return null;
  return prisma.user.findUnique({ where: { id: uid } });
}

export async function requireUser() {
  const u = await getCurrentUser();
  if (!u) throw new Response("Unauthorized", { status: 401 });
  return u;
}
