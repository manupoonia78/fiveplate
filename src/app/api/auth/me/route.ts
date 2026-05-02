import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ user: null });
  const { passwordHash, ...rest } = u;
  return NextResponse.json({ user: rest });
}
