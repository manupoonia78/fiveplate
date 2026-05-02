import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { safeRedis, redis } from "./redis";
import { randomBytes } from "crypto";

const COOKIE = "fp_session";
const SESSION_TTL = 60 * 60 * 24 * 30; // 30 days

function secret() {
  const s = process.env.JWT_SECRET || "dev-secret-change-me-please-32+chars";
  return new TextEncoder().encode(s);
}

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}
export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function createSession(userId: string) {
  const sid = randomBytes(24).toString("hex");
  const token = await new SignJWT({ uid: userId, sid })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL}s`)
    .sign(secret());

  // Track session in Redis for revocation/fast lookup.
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

export async function getSessionUserId(): Promise<string | null> {
  const c = cookies().get(COOKIE);
  if (!c?.value) return null;
  try {
    const { payload } = await jwtVerify(c.value, secret());
    const uid = (payload as any).uid as string | undefined;
    const sid = (payload as any).sid as string | undefined;
    if (!uid) return null;
    // Optional revocation check via Redis (skip if Redis is down).
    try {
      const stored = await redis.get(`sess:${sid}`);
      if (stored && stored !== uid) return null;
    } catch {}
    return uid;
  } catch {
    return null;
  }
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
