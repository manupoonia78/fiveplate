import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { BodyMap } from "@/components/body/BodyMap";

export const metadata: Metadata = { title: "Body" };

export default async function BodyPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const trackingDays = Math.max(
    1,
    Math.floor((Date.now() - new Date(user.createdAt).getTime()) / 86_400_000) + 1,
  );

  return (
    <BodyMap
      me={{
        username: user.username,
        trackingDays,
        goals: {
          calories: user.dailyCalories ?? null,
          protein: user.dailyProteinG ?? null,
          carbs: user.dailyCarbsG ?? null,
          fat: user.dailyFatG ?? null,
        },
      }}
    />
  );
}
