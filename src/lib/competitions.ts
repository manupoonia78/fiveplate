import { prisma } from "./prisma";
import { safeRedis } from "./redis";

export async function recomputeScore(userId: string, competitionId: string) {
  const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
  if (!comp) return;
  const meals = await prisma.mealLog.findMany({
    where: {
      userId,
      competitionId,
      createdAt: { gte: comp.startDate, lte: comp.endDate },
    },
  });
  let score = 0;
  switch (comp.type) {
    case "CALORIES":   score = meals.reduce((s, m) => s + m.caloriesKcal, 0); break;
    case "PROTEIN":    score = meals.reduce((s, m) => s + m.proteinG, 0); break;
    case "CARBS":      score = meals.reduce((s, m) => s + m.carbsG, 0); break;
    case "FAT":        score = meals.reduce((s, m) => s + m.fatG, 0); break;
    case "MEAL_COUNT": score = meals.length; break;
    case "CUSTOM_METRIC": score = meals.length; break;
  }

  await prisma.competitionParticipant.upsert({
    where: { userId_competitionId: { userId, competitionId } },
    create: { userId, competitionId, score },
    update: { score },
  });

  await safeRedis(async (r) => {
    await r.zadd(`comp:${competitionId}:lb`, score, userId);
    await r.expire(`comp:${competitionId}:lb`, 60 * 60 * 24);
  }, undefined);

  await rerank(competitionId);
}

export async function rerank(competitionId: string) {
  const ps = await prisma.competitionParticipant.findMany({
    where: { competitionId },
    orderBy: { score: "desc" },
  });
  await Promise.all(
    ps.map((p, i) =>
      prisma.competitionParticipant.update({
        where: { id: p.id },
        data: { rank: i + 1 },
      })
    )
  );
}

export function competitionStatus(c: { startDate: Date; endDate: Date; status: string }) {
  const now = new Date();
  if (now < c.startDate) return "DRAFT";
  if (now > c.endDate) return "ENDED";
  return "ACTIVE";
}
