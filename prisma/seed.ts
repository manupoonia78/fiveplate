/* eslint-disable no-console */
import { PrismaClient, MealType, CompetitionType, CompetitionScope, CompetitionStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const CITIES = ["Bangalore", "Mumbai", "Delhi", "Pune", "Hyderabad", "Chennai", "Kolkata"];

const USERS = [
  { username: "alice",   displayName: "Alice Sharma",     city: "Bangalore", isVeg: true,  bio: "Veg foodie. Dosa hunter." },
  { username: "rahul",   displayName: "Rahul Mehta",      city: "Mumbai",    isVeg: false, bio: "Mumbai street food + protein goals." },
  { username: "priya",   displayName: "Priya Iyer",       city: "Bangalore", isVeg: true,  bio: "Idli sambhar, every Sunday." },
  { username: "arjun",   displayName: "Arjun Kapoor",     city: "Delhi",     isVeg: false, bio: "Beer marathon enthusiast." },
  { username: "sneha",   displayName: "Sneha Reddy",      city: "Hyderabad", isVeg: false, bio: "Biryani is a love language." },
  { username: "vikram",  displayName: "Vikram Singh",     city: "Pune",      isVeg: false, bio: "Lifting, eating, repeating." },
  { username: "ananya",  displayName: "Ananya Das",       city: "Kolkata",   isVeg: true,  bio: "Bengali sweets > everything." },
  { username: "karan",   displayName: "Karan Malhotra",   city: "Delhi",     isVeg: false, bio: "Punjabi by genes, butter chicken by choice." },
  { username: "meera",   displayName: "Meera Pillai",     city: "Chennai",   isVeg: true,  bio: "Filter coffee + dosa." },
  { username: "rohan",   displayName: "Rohan Patel",      city: "Mumbai",    isVeg: true,  bio: "Gujarati thali every weekend." },
  { username: "tanvi",   displayName: "Tanvi Joshi",      city: "Pune",      isVeg: false, bio: "Tracking macros, breaking PRs." },
  { username: "neha",    displayName: "Neha Krishnan",    city: "Bangalore", isVeg: true,  bio: "Smoothie bowls and yoga." },
];

type FoodCat = {
  category: string;
  cuisine: string;
  isVeg: boolean;
  // Image URLs from foodish-api.com (stable public CDN of real food photos)
  imgs: string[];
  // Plausible macro range
  kcal: [number, number];
  protein: [number, number];
  carbs: [number, number];
  fat: [number, number];
  ingredients: string[];
  type: MealType;
};

const foods: FoodCat[] = [
  {
    category: "Chicken Biryani", cuisine: "Indian", isVeg: false, type: "LUNCH",
    imgs: range(30).map((n) => `https://foodish-api.com/images/biryani/biryani${n + 1}.jpg`),
    kcal: [550, 720], protein: [28, 42], carbs: [60, 85], fat: [18, 30],
    ingredients: ["basmati rice", "chicken", "onion", "yogurt", "spices"],
  },
  {
    category: "Butter Chicken", cuisine: "Indian", isVeg: false, type: "DINNER",
    imgs: range(25).map((n) => `https://foodish-api.com/images/butter-chicken/butter-chicken${n + 1}.jpg`),
    kcal: [480, 640], protein: [32, 45], carbs: [22, 38], fat: [26, 38],
    ingredients: ["chicken", "tomato", "cream", "butter", "spices"],
  },
  {
    category: "Masala Dosa", cuisine: "Indian", isVeg: true, type: "BREAKFAST",
    imgs: range(20).map((n) => `https://foodish-api.com/images/dosa/dosa${n + 1}.jpg`),
    kcal: [320, 480], protein: [8, 14], carbs: [55, 75], fat: [10, 18],
    ingredients: ["rice", "lentils", "potato", "onion", "spices"],
  },
  {
    category: "Idli Sambar", cuisine: "Indian", isVeg: true, type: "BREAKFAST",
    imgs: range(20).map((n) => `https://foodish-api.com/images/idly/idly${n + 1}.jpg`),
    kcal: [220, 340], protein: [10, 15], carbs: [40, 55], fat: [3, 8],
    ingredients: ["rice", "lentils", "tamarind", "vegetables"],
  },
  {
    category: "Samosa", cuisine: "Indian", isVeg: true, type: "SNACK",
    imgs: range(20).map((n) => `https://foodish-api.com/images/samosa/samosa${n + 1}.jpg`),
    kcal: [220, 320], protein: [5, 9], carbs: [25, 38], fat: [10, 18],
    ingredients: ["flour", "potato", "peas", "spices"],
  },
  {
    category: "Margherita Pizza", cuisine: "Italian", isVeg: true, type: "DINNER",
    imgs: range(40).map((n) => `https://foodish-api.com/images/pizza/pizza${n + 1}.jpg`),
    kcal: [620, 880], protein: [22, 32], carbs: [70, 95], fat: [22, 36],
    ingredients: ["dough", "tomato", "mozzarella", "basil"],
  },
  {
    category: "Spaghetti Carbonara", cuisine: "Italian", isVeg: false, type: "DINNER",
    imgs: range(20).map((n) => `https://foodish-api.com/images/pasta/pasta${n + 1}.jpg`),
    kcal: [580, 780], protein: [24, 34], carbs: [65, 85], fat: [22, 32],
    ingredients: ["pasta", "egg", "pancetta", "parmesan"],
  },
  {
    category: "Cheeseburger", cuisine: "American", isVeg: false, type: "LUNCH",
    imgs: range(50).map((n) => `https://foodish-api.com/images/burger/burger${n + 1}.jpg`),
    kcal: [620, 880], protein: [28, 42], carbs: [40, 58], fat: [32, 48],
    ingredients: ["beef", "cheese", "bun", "lettuce", "tomato"],
  },
  {
    category: "Fried Rice", cuisine: "Chinese", isVeg: true, type: "LUNCH",
    imgs: range(20).map((n) => `https://foodish-api.com/images/rice/rice${n + 1}.jpg`),
    kcal: [380, 540], protein: [10, 18], carbs: [60, 80], fat: [10, 18],
    ingredients: ["rice", "egg", "soy sauce", "vegetables"],
  },
  {
    category: "Chocolate Cake", cuisine: "Dessert", isVeg: true, type: "DESSERT",
    imgs: range(30).map((n) => `https://foodish-api.com/images/dessert/dessert${n + 1}.jpg`),
    kcal: [320, 520], protein: [4, 8], carbs: [40, 60], fat: [14, 26],
    ingredients: ["flour", "cocoa", "sugar", "butter", "egg"],
  },
];

const captions = [
  "Sunday well spent 🌶️", "Macros looking 👌", "Weekend cheat day", "Post-workout fuel",
  "Mom's recipe never disappoints", "First time at this place — worth it",
  "Hitting that protein goal", "Comfort food unlocked", "Office lunch 🥲", "",
  "Late night cravings won", "Beer marathon prep 🍺",
];

const comments = [
  "looks amazing!", "where is this?", "saving for later", "macros are wild 🔥",
  "need the recipe", "I had this yesterday too!", "🤤🤤", "absolute unit",
  "trying this next week", "great plating",
];

function range(n: number) { return Array.from({ length: n }, (_, i) => i); }
function rand<T>(arr: T[]) { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min: number, max: number) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function randFloat(min: number, max: number, decimals = 1) {
  const f = Math.random() * (max - min) + min;
  return Math.round(f * 10 ** decimals) / 10 ** decimals;
}
function pickN<T>(arr: T[], n: number): T[] {
  const a = [...arr]; const out: T[] = [];
  while (out.length < n && a.length) out.push(a.splice(randInt(0, a.length - 1), 1)[0]);
  return out;
}
function startOfDay(d = new Date()) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function daysAgo(n: number) { const d = startOfDay(); d.setDate(d.getDate() - n); return d; }

async function main() {
  console.log("🧹 Wiping existing data…");
  // Delete in dependency order.
  await prisma.competitionInvite.deleteMany();
  await prisma.competitionParticipant.deleteMany();
  await prisma.mealComment.deleteMany();
  await prisma.mealLike.deleteMany();
  await prisma.mealSave.deleteMany();
  await prisma.streakLog.deleteMany();
  await prisma.mealLog.deleteMany();
  await prisma.competition.deleteMany();
  await prisma.follow.deleteMany();
  await prisma.user.deleteMany();

  console.log("👥 Creating users…");
  const passwordHash = await bcrypt.hash("password123", 10);
  const users = await Promise.all(
    USERS.map((u) =>
      prisma.user.create({
        data: {
          username: u.username,
          displayName: u.displayName,
          email: `${u.username}@fiveplate.test`,
          passwordHash,
          city: u.city,
          isVeg: u.isVeg,
          bio: u.bio,
          dietaryTags: u.isVeg ? ["vegetarian"] : [],
        },
      })
    )
  );
  console.log(`   ${users.length} users (password: "password123")`);

  console.log("🤝 Building follow graph…");
  let followCount = 0;
  for (const u of users) {
    const others = users.filter((x) => x.id !== u.id);
    const targets = pickN(others, randInt(2, 6));
    for (const t of targets) {
      await prisma.follow.create({ data: { followerId: u.id, followingId: t.id } });
      followCount++;
    }
  }
  console.log(`   ${followCount} follow edges`);

  console.log("🏆 Creating competitions…");
  const now = startOfDay();
  const compsData = [
    {
      title: "Bangalore Beer Week", description: "Most calories logged this weekend in Bangalore. May the best plate win.",
      type: "CALORIES" as CompetitionType, scope: "CITY" as CompetitionScope, city: "Bangalore",
      start: daysAgo(2), end: daysAgo(-5), creator: users[0],
      rules: "Tag every meal/drink. Most calories wins. No mock entries.",
    },
    {
      title: "150g Protein Challenge", description: "Hit 150g protein every day for 7 days. Hardest part: leg day.",
      type: "PROTEIN" as CompetitionType, scope: "PUBLIC" as CompetitionScope,
      start: daysAgo(3), end: daysAgo(-4), creator: users[1], targetMetric: 150,
      rules: "Log meals with high-protein focus. Tagged meals count toward your score.",
    },
    {
      title: "Mumbai Street Food Marathon", description: "Most meals logged in Mumbai this week. Vada pav counts.",
      type: "MEAL_COUNT" as CompetitionType, scope: "CITY" as CompetitionScope, city: "Mumbai",
      start: daysAgo(5), end: daysAgo(-2), creator: users[1],
      rules: "Each tagged meal = +1. Streets only.",
    },
    {
      title: "April Hyderabad Biryani Showdown", description: "Most calories tagged from biryani plates.",
      type: "CALORIES" as CompetitionType, scope: "CITY" as CompetitionScope, city: "Hyderabad",
      start: daysAgo(20), end: daysAgo(7), creator: users[4],
      rules: "Biryani only — judges may revoke non-biryani entries.",
    },
    {
      title: "Veg-only Week", description: "Plant power. Most meals logged this week — vegetarian only.",
      type: "MEAL_COUNT" as CompetitionType, scope: "PUBLIC" as CompetitionScope,
      start: daysAgo(4), end: daysAgo(-3), creator: users[2],
      rules: "Vegetarian meals only.",
    },
  ];

  const comps = await Promise.all(
    compsData.map((c) =>
      prisma.competition.create({
        data: {
          creatorId: c.creator.id,
          title: c.title, description: c.description,
          type: c.type, scope: c.scope, city: c.city,
          startDate: c.start, endDate: c.end,
          status: c.end < now ? "ENDED" : (c.start <= now ? "ACTIVE" : "DRAFT") as CompetitionStatus,
          rules: c.rules,
          targetMetric: c.targetMetric,
        },
      })
    )
  );
  console.log(`   ${comps.length} competitions`);

  console.log("👫 Adding participants…");
  for (const c of comps) {
    const cityMatch = c.city ? users.filter((u) => u.city === c.city) : users;
    const pool = cityMatch.length >= 3 ? cityMatch : users;
    const participants = pickN(pool, Math.min(pool.length, randInt(4, 8)));
    if (!participants.find((p) => p.id === c.creatorId)) {
      const creator = users.find((u) => u.id === c.creatorId)!;
      participants.push(creator);
    }
    for (const p of participants) {
      await prisma.competitionParticipant.create({
        data: { userId: p.id, competitionId: c.id },
      });
    }
    await prisma.competition.update({
      where: { id: c.id },
      data: { participantCount: participants.length },
    });
  }

  console.log("🍽️  Generating meals…");
  let mealCount = 0;
  for (const u of users) {
    // Each user logs ~ 5-15 meals across the past 21 days.
    const n = randInt(5, 15);
    for (let i = 0; i < n; i++) {
      const food = u.isVeg
        ? rand(foods.filter((f) => f.isVeg))
        : rand(foods);
      const daysBack = randInt(0, 21);
      const createdAt = new Date(daysAgo(daysBack).getTime() + randInt(8, 22) * 3600_000 + randInt(0, 59) * 60_000);

      // Maybe tag a competition.
      let competitionId: string | null = null;
      const matchingComps = comps.filter((c) =>
        createdAt >= c.startDate &&
        createdAt <= c.endDate &&
        (!c.city || c.city === u.city)
      );
      if (matchingComps.length && Math.random() < 0.55) {
        const joined = await prisma.competitionParticipant.findFirst({
          where: { userId: u.id, competitionId: { in: matchingComps.map((c) => c.id) } },
        });
        if (joined) competitionId = joined.competitionId;
      }

      const kcal = randInt(food.kcal[0], food.kcal[1]);
      const protein = randFloat(food.protein[0], food.protein[1]);
      const carbs = randFloat(food.carbs[0], food.carbs[1]);
      const fat = randFloat(food.fat[0], food.fat[1]);

      const meal = await prisma.mealLog.create({
        data: {
          userId: u.id,
          imageUrl: rand(food.imgs),
          caption: Math.random() < 0.6 ? rand(captions) : null,
          location: Math.random() < 0.4 ? rand(["Home", "Office", "MG Road", "Indiranagar", "Bandra"]) : null,
          mealType: food.type,
          mealName: food.category,
          cuisine: food.cuisine,
          servingSizeG: randInt(180, 480),
          caloriesKcal: kcal,
          proteinG: protein,
          carbsG: carbs,
          fatG: fat,
          fiberG: randFloat(2, 12),
          sugarG: randFloat(2, 18),
          sodiumMg: randInt(180, 1100),
          isVegetarian: food.isVeg,
          mainIngredients: food.ingredients,
          aiConfidence: rand(["high", "high", "medium", "low"]),
          competitionId,
          createdAt,
        },
      });

      // Streak log (one per day)
      const day = startOfDay(createdAt);
      await prisma.streakLog.upsert({
        where: { userId_logDate: { userId: u.id, logDate: day } },
        create: { userId: u.id, logDate: day },
        update: {},
      });

      // Likes from random other users.
      const likers = pickN(users.filter((x) => x.id !== u.id), randInt(0, 6));
      for (const l of likers) {
        await prisma.mealLike.create({ data: { userId: l.id, mealId: meal.id } });
      }
      // Comments.
      const commenters = pickN(users.filter((x) => x.id !== u.id), randInt(0, 3));
      for (const c of commenters) {
        await prisma.mealComment.create({
          data: { userId: c.id, mealId: meal.id, text: rand(comments) },
        });
      }
      // Saves.
      const savers = pickN(users.filter((x) => x.id !== u.id), randInt(0, 2));
      for (const s of savers) {
        await prisma.mealSave.create({ data: { userId: s.id, mealId: meal.id } });
      }

      await prisma.mealLog.update({
        where: { id: meal.id },
        data: {
          likeCount: likers.length,
          commentCount: commenters.length,
          saveCount: savers.length,
        },
      });

      mealCount++;
    }
  }
  console.log(`   ${mealCount} meals (with likes/comments/saves)`);

  console.log("🔥 Computing streaks…");
  for (const u of users) {
    const logs = await prisma.streakLog.findMany({
      where: { userId: u.id }, orderBy: { logDate: "desc" },
    });
    const dates = logs.map((l) => startOfDay(l.logDate).getTime());
    let current = 0, longest = 0, run = 0;
    const cursor = startOfDay().getTime();
    if (dates.includes(cursor) || dates.includes(cursor - 86400_000)) {
      let walker = dates.includes(cursor) ? cursor : cursor - 86400_000;
      while (dates.includes(walker)) { current++; walker -= 86400_000; }
    }
    const sorted = [...dates].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length; i++) {
      run = i === 0 || sorted[i] - sorted[i - 1] === 86400_000 ? run + 1 : 1;
      longest = Math.max(longest, run);
    }

    const totals = await prisma.mealLog.aggregate({
      where: { userId: u.id },
      _count: { _all: true },
    });
    const meals = totals._count._all;

    // Pick plausible daily goals so demo users can show progress.
    const dailyCalories = randInt(1700, 2400);
    const dailyProteinG = randInt(80, 160);
    const dailyCarbsG   = randInt(180, 280);
    const dailyFatG     = randInt(50, 90);

    await prisma.user.update({
      where: { id: u.id },
      data: {
        currentStreak: current, longestStreak: longest,
        lastLogDate: dates.length ? new Date(Math.max(...dates)) : null,
        totalMeals: meals,
        dailyCalories, dailyProteinG, dailyCarbsG, dailyFatG,
      },
    });
  }

  console.log("📊 Recomputing competition scores + ranks…");
  for (const c of comps) {
    const participants = await prisma.competitionParticipant.findMany({ where: { competitionId: c.id } });
    for (const p of participants) {
      const meals = await prisma.mealLog.findMany({
        where: {
          userId: p.userId,
          competitionId: c.id,
          createdAt: { gte: c.startDate, lte: c.endDate },
        },
      });
      let score = 0;
      switch (c.type) {
        case "CALORIES":   score = meals.reduce((s, m) => s + m.caloriesKcal, 0); break;
        case "PROTEIN":    score = meals.reduce((s, m) => s + m.proteinG, 0); break;
        case "CARBS":      score = meals.reduce((s, m) => s + m.carbsG, 0); break;
        case "FAT":        score = meals.reduce((s, m) => s + m.fatG, 0); break;
        case "MEAL_COUNT": score = meals.length; break;
        default:           score = meals.length;
      }
      await prisma.competitionParticipant.update({ where: { id: p.id }, data: { score } });
    }
    const ranked = await prisma.competitionParticipant.findMany({
      where: { competitionId: c.id }, orderBy: { score: "desc" },
    });
    await Promise.all(
      ranked.map((p, i) =>
        prisma.competitionParticipant.update({ where: { id: p.id }, data: { rank: i + 1 } })
      )
    );
  }

  console.log("\n✨ Seed complete.");
  console.log("   Test login: any of these usernames + password 'password123'");
  USERS.forEach((u) => console.log(`     - ${u.username.padEnd(8)} (${u.displayName}, ${u.city})`));
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
