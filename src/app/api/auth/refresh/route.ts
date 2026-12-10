import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { issueTokens, verifyRefresh, revokeRefresh } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";

const Body = z.object({ refresh: z.string().min(20) });

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") ?? "unknown";
  const rl = await rateLimit(`refresh:${ip}`, 30, 60);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  let body;
  try { body = Body.parse(await req.json()); }
  catch { return NextResponse.json({ error: "validation" }, { status: 400 }); }

  const v = await verifyRefresh(body.refresh);
  if (!v) return NextResponse.json({ error: "invalid_refresh" }, { status: 401 });

  // Rotate: revoke the presented refresh, issue a fresh pair.
  await revokeRefresh(v.rid);
  const tokens = await issueTokens(v.userId);
  return NextResponse.json(tokens);
}
