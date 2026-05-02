import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import Nav from "@/components/Nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <>
      <Nav me={{
        username: user.username,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        currentStreak: user.currentStreak,
      }}/>
      <main className="max-w-lg mx-auto px-4 pb-24 pt-4">{children}</main>
    </>
  );
}
