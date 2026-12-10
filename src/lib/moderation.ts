import { prisma } from "./prisma";

// Trust & safety helpers backing App Store Review Guideline 1.2.
//
// Blocking is SYMMETRIC for visibility: if either party blocked the other,
// neither sees the other's content. Blocking only one direction leaks the
// blocker's plates back to the person they blocked, which is exactly the
// harassment vector the block is meant to close.

/**
 * Every user id the given user must not see content from — union of
 * "people I blocked" and "people who blocked me".
 *
 * Returns [] for signed-out callers so public/anonymous reads stay cheap.
 */
export async function hiddenUserIds(userId?: string | null): Promise<string[]> {
  if (!userId) return [];
  const rows = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  if (!rows.length) return [];
  const ids = new Set<string>();
  for (const r of rows) {
    ids.add(r.blockerId === userId ? r.blockedId : r.blockerId);
  }
  return [...ids];
}

/**
 * Prisma `where` fragment that excludes blocked users. Spread into any query
 * whose rows carry a `userId` column:
 *
 *   where: { isPublic: true, ...excludeBlocked(ids) }
 *
 * Returns an empty object when there's nothing to hide, so we never emit a
 * pointless `NOT IN ()` against the database.
 */
export function excludeBlocked(ids: string[], column = "userId") {
  if (!ids.length) return {};
  return { [column]: { notIn: ids } };
}

/** True when either user has blocked the other. */
export async function isBlockedBetween(a: string, b: string): Promise<boolean> {
  if (a === b) return false;
  const hit = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    select: { id: true },
  });
  return !!hit;
}

/** True when `viewer` has blocked `target` (one direction only — for UI state). */
export async function hasBlocked(viewer: string, target: string): Promise<boolean> {
  const hit = await prisma.block.findUnique({
    where: { blockerId_blockedId: { blockerId: viewer, blockedId: target } },
    select: { id: true },
  });
  return !!hit;
}
