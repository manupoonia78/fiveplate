import http2 from "node:http2";
import { SignJWT, importPKCS8 } from "jose";
import { prisma } from "@/lib/prisma";

/*
 * APNs sender. Deliberately dependency-free: `jose` (already here for auth)
 * signs the ES256 provider token and Node's built-in http2 speaks to Apple.
 * Pulling in Firebase would have added ~8MB to the app binary for a transport
 * we don't otherwise need.
 *
 * Required env (push is a no-op without them, so the app runs fine locally):
 *   APNS_KEY_ID      – the 10-char Key ID of the .p8
 *   APNS_TEAM_ID     – Apple developer Team ID
 *   APNS_BUNDLE_ID   – e.g. com.fiveplate.fiveplate
 *   APNS_PRIVATE_KEY – contents of AuthKey_XXX.p8 (PEM, \n allowed escaped)
 */

const HOST_PROD = "https://api.push.apple.com";
const HOST_SANDBOX = "https://api.sandbox.push.apple.com";

export type PushPayload = {
  title: string;
  body: string;
  /** Routed by the app to deep-link the tap. */
  data?: Record<string, string>;
  /** Drives the red badge; omit to leave it untouched. */
  badge?: number;
  /** APNs collapse key — a later push with the same id replaces the earlier. */
  collapseId?: string;
  threadId?: string;
};

function config() {
  const keyId = process.env.APNS_KEY_ID;
  const teamId = process.env.APNS_TEAM_ID;
  const bundleId = process.env.APNS_BUNDLE_ID;
  const privateKey = process.env.APNS_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!keyId || !teamId || !bundleId || !privateKey) return null;
  return { keyId, teamId, bundleId, privateKey };
}

export function pushConfigured() {
  return config() !== null;
}

// Apple rejects provider tokens older than 1h and rate-limits token minting,
// so cache and refresh a little early.
let cachedToken: { jwt: string; mintedAt: number } | null = null;

async function providerToken(): Promise<string | null> {
  const cfg = config();
  if (!cfg) return null;
  const now = Date.now();
  if (cachedToken && now - cachedToken.mintedAt < 45 * 60 * 1000) {
    return cachedToken.jwt;
  }
  const key = await importPKCS8(cfg.privateKey, "ES256");
  const jwt = await new SignJWT({ iss: cfg.teamId, iat: Math.floor(now / 1000) })
    .setProtectedHeader({ alg: "ES256", kid: cfg.keyId })
    .sign(key);
  cachedToken = { jwt, mintedAt: now };
  return jwt;
}

type SendResult = { ok: boolean; status: number; reason?: string };

function postOne(
  host: string,
  token: string,
  jwt: string,
  bundleId: string,
  payload: PushPayload,
): Promise<SendResult> {
  return new Promise((resolve) => {
    const client = http2.connect(host);
    // Never let a hung connection wedge a request handler.
    const timer = setTimeout(() => {
      client.close();
      resolve({ ok: false, status: 0, reason: "timeout" });
    }, 8000);

    client.on("error", () => {
      clearTimeout(timer);
      resolve({ ok: false, status: 0, reason: "connection_error" });
    });

    const body = JSON.stringify({
      aps: {
        alert: { title: payload.title, body: payload.body },
        sound: "default",
        ...(payload.badge !== undefined ? { badge: payload.badge } : {}),
        ...(payload.threadId ? { "thread-id": payload.threadId } : {}),
      },
      ...(payload.data ?? {}),
    });

    const headers: Record<string, string> = {
      ":method": "POST",
      ":path": `/3/device/${token}`,
      authorization: `bearer ${jwt}`,
      "apns-topic": bundleId,
      "apns-push-type": "alert",
      "apns-priority": "10",
    };
    if (payload.collapseId) headers["apns-collapse-id"] = payload.collapseId.slice(0, 64);

    const req = client.request(headers);
    let status = 0;
    let data = "";
    req.on("response", (h) => { status = Number(h[":status"]) || 0; });
    req.on("data", (c) => { data += c; });
    req.on("end", () => {
      clearTimeout(timer);
      client.close();
      let reason: string | undefined;
      try { reason = data ? JSON.parse(data).reason : undefined; } catch { /* non-JSON */ }
      resolve({ ok: status === 200, status, reason });
    });
    req.on("error", () => {
      clearTimeout(timer);
      client.close();
      resolve({ ok: false, status: 0, reason: "stream_error" });
    });
    req.end(body);
  });
}

/**
 * Fan a payload out to every device a user has registered. Fire-and-forget
 * from the caller's perspective — a dead APNs must never fail a like.
 */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  const cfg = config();
  if (!cfg) return; // push not configured — in-app notification still lands

  const devices = await prisma.deviceToken.findMany({ where: { userId } });
  if (!devices.length) return;

  const jwt = await providerToken();
  if (!jwt) return;

  const dead: string[] = [];
  await Promise.all(
    devices.map(async (d) => {
      if (d.platform !== "ios") return; // Android/FCM not wired yet
      const host = d.sandbox ? HOST_SANDBOX : HOST_PROD;
      const res = await postOne(host, d.token, jwt, d.bundleId ?? cfg.bundleId, payload);
      // 410 = token no longer valid; 400 BadDeviceToken = wrong environment.
      if (res.status === 410 || res.reason === "BadDeviceToken" || res.reason === "Unregistered") {
        dead.push(d.token);
      }
    }),
  );

  if (dead.length) {
    await prisma.deviceToken.deleteMany({ where: { token: { in: dead } } }).catch(() => {});
  }
}

/** Unread count for the badge, so the number on the icon stays honest. */
export async function unreadBadgeCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { recipientId: userId, readAt: null } });
}
