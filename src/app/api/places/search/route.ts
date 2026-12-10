import { NextRequest, NextResponse } from "next/server";
import { GoogleAuth } from "google-auth-library";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";

// Restaurant search — proxies Google Places API server-side so the API
// key never leaves the backend. Returns a normalized shape the mobile
// autocomplete UI can render directly.
//
// Strategy:
//   - Uses the new Places API v1 (`places:searchText`) which merged Nearby
//     Search + Text Search + Autocomplete into one endpoint. Much cleaner
//     than legacy /place/nearbysearch/json.
//   - Biases toward the caller's coords when provided so a search for
//     "chai" from Bangalore returns Chai Point locations near them, not
//     random matches worldwide.
//   - Filters to food-related types (restaurant, cafe, bakery, etc.) so
//     results are actually somewhere you'd eat.
//
// AUTH — read this before touching the key:
//   The picker was dead in prod for weeks because `GOOGLE_PLACES_API_KEY`
//   was set but carried an *iOS app* application-restriction. A server has
//   no iOS bundle id, so every call came back
//   403 API_KEY_IOS_APP_BLOCKED and the picker showed "no results".
//   So: we try the key, and if Google rejects the *key itself* (as opposed
//   to the query) we fall back to a service-account OAuth token — Places
//   API (New) accepts OAuth, and `GOOGLE_CLOUD_CREDENTIALS_JSON` is already
//   in prod for Vertex. That way a mis-restricted key degrades instead of
//   taking the feature down, and the failure is named in the response.

export const runtime = "nodejs";
export const maxDuration = 15;

type PlaceHit = {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  primaryType?: string;
  distanceM?: number;
};

const FOOD_TYPES = [
  "restaurant", "cafe", "bakery", "bar", "meal_takeaway",
  "meal_delivery", "food_court", "ice_cream_shop", "coffee_shop",
];

const SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
const FIELD_MASK =
  "places.id,places.displayName,places.formattedAddress,places.location,places.primaryType,places.types";

/** Key-level rejections. These mean "fix your credential", not "bad query". */
const KEY_BLOCKED_REASONS = [
  "API_KEY_IOS_APP_BLOCKED",
  "API_KEY_ANDROID_APP_BLOCKED",
  "API_KEY_HTTP_REFERRER_BLOCKED",
  "API_KEY_IP_ADDRESS_BLOCKED",
  "API_KEY_SERVICE_BLOCKED",
  "API_KEY_INVALID",
];

let _auth: GoogleAuth | null = null;
function auth(): GoogleAuth {
  if (_auth) return _auth;
  const scopes = ["https://www.googleapis.com/auth/cloud-platform"];
  // Same precedence as the Vertex client: inline credentials win, because a
  // file path is only ever meaningful on a dev machine.
  const inline = process.env.GOOGLE_CLOUD_CREDENTIALS_JSON;
  if (inline) {
    const raw = inline.trim().startsWith("{")
      ? inline
      : Buffer.from(inline, "base64").toString("utf8");
    _auth = new GoogleAuth({ scopes, credentials: JSON.parse(raw) });
  } else {
    _auth = new GoogleAuth({ scopes });
  }
  return _auth;
}

function hasOauthCredentials(): boolean {
  return !!(
    process.env.GOOGLE_CLOUD_CREDENTIALS_JSON ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS
  );
}

async function searchWithKey(key: string, payload: unknown): Promise<Response> {
  return fetch(SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      // FieldMask keeps the response payload small — Google bills per field.
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify(payload),
  });
}

async function searchWithOauth(payload: unknown): Promise<Response> {
  const a = auth();
  const client = await a.getClient();
  const token = await client.getAccessToken();
  const project =
    process.env.GOOGLE_CLOUD_PROJECT || (await a.getProjectId());
  return fetch(SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token.token}`,
      // Required for OAuth calls: names the project that gets billed/quota'd.
      "X-Goog-User-Project": project,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify(payload),
  });
}

/** Pulls Google's machine-readable `reason` out of an error body. */
function errorReason(body: string): string | null {
  try {
    const j = JSON.parse(body);
    const details = j?.error?.details;
    if (Array.isArray(details)) {
      for (const d of details) if (d?.reason) return String(d.reason);
    }
    return j?.error?.status ?? null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const rl = await rateLimit(`places:${user.id}`, 60, 60);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key && !hasOauthCredentials()) {
    return NextResponse.json(
      { error: "places_not_configured", results: [] },
      { status: 503 },
    );
  }

  let body: { q?: unknown; lat?: unknown; lng?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad_json" }, { status: 400 }); }

  const q = typeof body.q === "string" ? body.q.trim() : "";
  const lat = typeof body.lat === "number" ? body.lat : null;
  const lng = typeof body.lng === "number" ? body.lng : null;

  if (q.length < 2 && (lat == null || lng == null)) {
    return NextResponse.json({ results: [] });
  }

  const payload = {
    textQuery: q.length >= 2 ? q : "restaurants",
    maxResultCount: 10,
    // Bias toward the caller's location (10km radius) so "chai point"
    // returns nearby branches, not a random location in another city.
    ...(lat != null && lng != null
      ? {
          locationBias: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius: 10_000,
            },
          },
        }
      : {}),
  };

  try {
    let r: Response | null = null;
    let usedOauth = false;

    if (key) {
      r = await searchWithKey(key, payload);
      if (!r.ok) {
        const text = await r.clone().text();
        const reason = errorReason(text);
        console.error("[places.search] key path failed", r.status, reason, text.slice(0, 300));
        // A blocked/invalid key is a credential problem, not a query problem —
        // retry as the service account rather than failing the picker.
        if (KEY_BLOCKED_REASONS.includes(reason ?? "") && hasOauthCredentials()) {
          r = null;
        }
      }
    }

    if (r == null) {
      usedOauth = true;
      r = await searchWithOauth(payload);
    }

    if (!r.ok) {
      const text = await r.text();
      const reason = errorReason(text);
      console.error(
        `[places.search] google error (${usedOauth ? "oauth" : "key"})`,
        r.status,
        text.slice(0, 400),
      );
      return NextResponse.json(
        { error: "upstream_failed", status: r.status, reason, results: [] },
        { status: 502 },
      );
    }

    const data = await r.json();
    const places = (data.places ?? []) as any[];

    // Filter to food-adjacent types and shape for the mobile UI.
    const results: PlaceHit[] = places
      .filter((p) => {
        const types: string[] = p.types ?? [];
        return types.some((t) => FOOD_TYPES.includes(t)) || FOOD_TYPES.includes(p.primaryType);
      })
      .map((p) => {
        const plat = p.location?.latitude as number | undefined;
        const plng = p.location?.longitude as number | undefined;
        const hit: PlaceHit = {
          placeId: p.id,
          name: p.displayName?.text ?? "",
          address: p.formattedAddress ?? "",
          lat: plat ?? 0,
          lng: plng ?? 0,
          primaryType: p.primaryType,
        };
        if (lat != null && lng != null && plat != null && plng != null) {
          hit.distanceM = Math.round(haversineM(lat, lng, plat, plng));
        }
        return hit;
      })
      .filter((h) => h.placeId && h.name);

    // Sort by distance when we know it; otherwise trust Google's ranking.
    if (lat != null && lng != null) {
      results.sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0));
    }

    return NextResponse.json({ results });
  } catch (e) {
    console.error("[places.search] fetch error", e);
    return NextResponse.json(
      { error: "network_error", results: [] },
      { status: 502 },
    );
  }
}

function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
