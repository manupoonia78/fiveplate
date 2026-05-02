import { prisma } from "./prisma";

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function daysBetween(a: Date, b: Date) {
  return Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / 86400000);
}

export async function bumpStreak(userId: string) {
  const today = startOfDay(new Date());

  // Idempotent: skip if today's StreakLog already exists.
  const existing = await prisma.streakLog.findUnique({
    where: { userId_logDate: { userId, logDate: today } },
  });
  if (existing) return;

  await prisma.streakLog.create({ data: { userId, logDate: today } });

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return;

  let newStreak = 1;
  if (user.lastLogDate) {
    const diff = daysBetween(today, startOfDay(user.lastLogDate));
    if (diff === 0) newStreak = user.currentStreak; // shouldn't happen due to guard above
    else if (diff === 1) newStreak = user.currentStreak + 1;
    else newStreak = 1;
  }

  const longest = Math.max(user.longestStreak, newStreak);
  await prisma.user.update({
    where: { id: userId },
    data: { currentStreak: newStreak, longestStreak: longest, lastLogDate: today },
  });
}
