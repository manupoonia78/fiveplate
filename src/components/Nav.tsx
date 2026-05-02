"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, Trophy, Search, User as UserIcon, PlusCircle, LogOut, Flame } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/Avatar";

type Me = {
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  currentStreak: number;
};

// Routes that should not render the global nav (focused full-screen flows).
const HIDE_NAV_PREFIXES = ["/goals/plan"];

export default function Nav({ me }: { me: Me }) {
  const path = usePathname();
  const router = useRouter();

  if (HIDE_NAV_PREFIXES.some((p) => path === p || path.startsWith(p + "/"))) {
    return null;
  }

  const items = [
    { href: "/feed", label: "Feed", icon: Home },
    { href: "/explore", label: "Explore", icon: Search },
    { href: "/log", label: "Log", icon: PlusCircle, accent: true },
    { href: "/competitions", label: "Compete", icon: Trophy },
    { href: `/u/${me.username}`, label: "Me", icon: UserIcon },
  ];

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/"); router.refresh();
  }

  return (
    <>
      {/* Top bar */}
      <header className="sticky top-0 z-40 w-full bg-bg/80 backdrop-blur-md border-b border-line">
        <div className="max-w-lg mx-auto h-14 flex items-center justify-between px-4 gap-3">
          <Link href="/feed" className="font-display text-xl font-bold tracking-tight flex items-center gap-2">
            <span>🍽️</span> fiveplate
          </Link>
          <div className="flex items-center gap-2">
            {me.currentStreak > 0 && (
              <span className="pill-amber text-xs">
                <Flame className="w-3 h-3"/> {me.currentStreak}d
              </span>
            )}
            <Link href={`/u/${me.username}`}>
              <Avatar url={me.avatarUrl} name={me.displayName} size="xs"/>
            </Link>
            <button onClick={logout} title="Logout" className="w-8 h-8 grid place-items-center rounded-full hover:bg-white text-ink-muted">
              <LogOut className="w-4 h-4"/>
            </button>
          </div>
        </div>
      </header>

      {/* Bottom tab bar */}
      <nav aria-label="Main navigation" className="fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-line">
        <ul className="max-w-lg mx-auto flex items-center justify-around h-16 px-1">
          {items.map(({ href, label, icon: Icon, accent }) => {
            const active = path === href || (href !== "/feed" && path.startsWith(href));
            return (
              <li key={href} className="flex-1">
                <Link href={href} aria-current={active ? "page" : undefined}
                  className="flex flex-col items-center justify-center gap-1 h-full w-full relative">
                  <span className="relative flex items-center justify-center">
                    <Icon className={cn(
                      "transition-colors",
                      accent ? "size-8 text-amber stroke-[1.75]"
                             : active ? "size-6 text-ink stroke-2"
                                      : "size-6 text-ink-muted stroke-[1.5]"
                    )}/>
                    {active && !accent && (
                      <span aria-hidden className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 size-1 rounded-full bg-amber"/>
                    )}
                  </span>
                  <span className={cn(
                    "text-[10px] font-medium leading-none",
                    accent ? "text-amber" : active ? "text-ink" : "text-ink-muted"
                  )}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
