import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import FeedClient from "./FeedClient";

export default async function FeedPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <FeedClient
      me={{
        username: user.username,
        currentStreak: user.currentStreak,
        goals: {
          calories: user.dailyCalories ?? null,
          protein: user.dailyProteinG ?? null,
        },
      }}
    />
  );
}
