import { prisma } from "@/lib/prisma";
import { sendPushToUser, unreadBadgeCount } from "./apns";

/*
 * Push copy for social events. Kept in one place so a like and a comment read
 * like they came from the same product, and so the grouping keys stay
 * consistent: everything about one meal shares a thread so iOS stacks it, and
 * likes on one meal share a collapse-id so ten likes replace each other in the
 * shade instead of burying the user.
 */

function firstName(displayName: string) {
  return displayName.trim().split(/\s+/)[0] || displayName;
}

function mealLabel(mealName: string | null) {
  const n = mealName?.trim();
  return n && n.length ? n : "your plate";
}

async function actorAndMeal(actorId: string, mealId: string) {
  const [actor, meal] = await Promise.all([
    prisma.user.findUnique({ where: { id: actorId }, select: { displayName: true, username: true } }),
    prisma.mealLog.findUnique({ where: { id: mealId }, select: { mealName: true } }),
  ]);
  return { actor, meal };
}

export async function pushLike(opts: { recipientId: string; actorId: string; mealId: string }) {
  const { actor, meal } = await actorAndMeal(opts.actorId, opts.mealId);
  if (!actor) return;

  // How many people have liked this meal — turns the 3rd+ like into social
  // proof ("Ana and 4 others") rather than another identical ping.
  const likeCount = await prisma.mealLike.count({ where: { mealId: opts.mealId } });
  const others = likeCount - 1;

  const title =
    others > 0
      ? `${firstName(actor.displayName)} and ${others} ${others === 1 ? "other" : "others"} liked your plate`
      : `${firstName(actor.displayName)} liked your plate`;

  await sendPushToUser(opts.recipientId, {
    title,
    body: mealLabel(meal?.mealName ?? null),
    badge: await unreadBadgeCount(opts.recipientId),
    threadId: `meal-${opts.mealId}`,
    collapseId: `like-${opts.mealId}`,
    data: { type: "LIKE", mealId: opts.mealId, actor: actor.username },
  });
}

export async function pushComment(opts: {
  recipientId: string;
  actorId: string;
  mealId: string;
  text: string;
}) {
  const { actor, meal } = await actorAndMeal(opts.actorId, opts.mealId);
  if (!actor) return;

  await sendPushToUser(opts.recipientId, {
    title: `${firstName(actor.displayName)} commented on ${mealLabel(meal?.mealName ?? null)}`,
    body: opts.text.length > 140 ? `${opts.text.slice(0, 139)}…` : opts.text,
    badge: await unreadBadgeCount(opts.recipientId),
    threadId: `meal-${opts.mealId}`,
    // No collapse-id: every comment is distinct content and deserves its own row.
    data: { type: "COMMENT", mealId: opts.mealId, actor: actor.username },
  });
}
