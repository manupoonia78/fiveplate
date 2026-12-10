import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { prisma } from "./prisma";
import { randomBytes } from "crypto";

// Shared find-or-create + verify helpers for native mobile sign-in.
// Mobile clients receive an ID token from Apple/Google SDKs, then POST it
// here; we verify against the issuer's JWKS and resolve to a User.

const googleJwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const appleJwks  = createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));

export interface SocialIdentity {
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

export async function verifyGoogleIdToken(idToken: string, audience?: string | string[]): Promise<SocialIdentity | null> {
  // Accept tokens from any of our configured Google clients (iOS, Android, web).
  // `jose` accepts a string[] for `audience` and treats it as "any of these".
  const allowed = audience != null
    ? (Array.isArray(audience) ? audience : [audience])
    : [
        process.env.GOOGLE_IOS_CLIENT_ID,
        process.env.GOOGLE_ANDROID_CLIENT_ID,
        process.env.GOOGLE_MOBILE_CLIENT_ID, // legacy single-mobile var (still honored)
        process.env.GOOGLE_CLIENT_ID,        // web OAuth client
      ].filter((v): v is string => !!v && v.length > 0);

  if (allowed.length === 0) return null;

  try {
    const { payload } = await jwtVerify(idToken, googleJwks, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: allowed,
    });
    const email = (payload as any).email as string | undefined;
    if (!email) return null;
    return {
      email: email.toLowerCase(),
      emailVerified: (payload as any).email_verified === true,
      name: (payload as any).name,
      picture: (payload as any).picture,
    };
  } catch { return null; }
}

export async function verifyAppleIdToken(idToken: string, audience?: string): Promise<SocialIdentity | null> {
  try {
    const { payload } = await jwtVerify(idToken, appleJwks, {
      issuer: "https://appleid.apple.com",
      audience: audience || process.env.APPLE_BUNDLE_ID || "com.fiveplate.fiveplate",
    });
    const email = (payload as any).email as string | undefined;
    if (!email) return null;
    return {
      email: email.toLowerCase(),
      emailVerified: ((payload as any).email_verified === "true" || (payload as any).email_verified === true),
    };
  } catch { return null; }
}

function usernameSeed(email: string) {
  return email.split("@")[0]
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 22) || "user";
}

export async function findOrCreateSocialUser(id: SocialIdentity, fallbackDisplay?: string) {
  const existing = await prisma.user.findUnique({ where: { email: id.email } });
  if (existing) return existing;

  // Pick a unique username by appending a short suffix if needed.
  const seed = usernameSeed(id.email);
  for (let i = 0; i < 5; i++) {
    const candidate = i === 0 ? seed : `${seed}${randomBytes(2).toString("hex")}`;
    const clash = await prisma.user.findUnique({ where: { username: candidate } });
    if (!clash) {
      return prisma.user.create({
        data: {
          email: id.email,
          username: candidate,
          displayName: id.name || fallbackDisplay || candidate,
          passwordHash: "social:" + randomBytes(16).toString("hex"), // unusable, never compared
          avatarUrl: id.picture,
        },
      });
    }
  }
  // Last-ditch random username
  return prisma.user.create({
    data: {
      email: id.email,
      username: `user_${randomBytes(4).toString("hex")}`,
      displayName: id.name || fallbackDisplay || "Plate eater",
      passwordHash: "social:" + randomBytes(16).toString("hex"),
      avatarUrl: id.picture,
    },
  });
}
