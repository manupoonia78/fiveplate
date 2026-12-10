"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, PersonStanding, Search, User as UserIcon, Plus, Flame } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/Avatar";
import { Logo } from "@/components/Logo";
import { NotificationsBell } from "@/components/NotificationsBell";
import { ThemeToggle } from "@/components/ThemeToggle";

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

  if (HIDE_NAV_PREFIXES.some((p) => path === p || path.startsWith(p + "/"))) {
    return null;
  }

  // Compete left the tab bar when the Body console arrived — competitions
  // still live under /competitions, reachable from Explore.
  const items = [
    { href: "/feed", label: "Feed", icon: Home },
    { href: "/body", label: "Body", icon: PersonStanding },
    { href: "/log", label: "Log", icon: Plus, accent: true },
    { href: "/explore", label: "Explore", icon: Search },
    { href: `/u/${me.username}`, label: "Me", icon: UserIcon },
  ];

  return (
    <>
      {/* Top bar */}
      <header className="sticky top-0 z-40 w-full border-b border-line glass">
        <div className="mx-auto flex h-14 max-w-lg items-center justify-between gap-2 px-4">
          <Link href="/feed" className="flex items-center gap-2 font-display text-xl font-bold tracking-tight">
            <Logo size={28} />
            fiveplate
          </Link>
          <div className="flex items-center gap-1.5">
            {me.currentStreak > 0 && (
              <span className="pill-amber tnum text-xs" title={`${me.currentStreak}-day streak`}>
                <Flame className="h-3 w-3" /> {me.currentStreak}d
              </span>
            )}
            <ThemeToggle className="h-8 w-8" />
            <NotificationsBell />
            <Link href={`/u/${me.username}`} aria-label="Your profile" className="ml-0.5">
              <Avatar url={me.avatarUrl} name={me.displayName} size="xs" />
            </Link>
          </div>
        </div>
      </header>

      {/* Bottom tab bar */}
      <nav
        aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md safe-bottom"
      >
        <ul className="mx-auto flex h-16 max-w-lg items-center justify-around px-1">
          {items.map(({ href, label, icon: Icon, accent }) => {
            const active = path === href || (href !== "/feed" && path.startsWith(href));

            if (accent) {
              // Raised center action: logging is the product's heartbeat.
              return (
                <li key={href} className="flex-1">
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className="relative -mt-5 flex flex-col items-center justify-center gap-1"
                  >
                    <span
                      className={cn(
                        "grid h-12 w-12 place-items-center rounded-2xl text-white shadow-glow transition-transform duration-200 active:scale-95",
                        active ? "scale-105" : "hover:scale-105",
                      )}
                      style={{ background: "linear-gradient(135deg, rgb(var(--pulse)), rgb(var(--pulse-2)))" }}
                    >
                      <Icon className="size-6 stroke-[2.25]" />
                    </span>
                    <span className="text-[10px] font-semibold leading-none text-pulse">{label}</span>
                  </Link>
                </li>
              );
            }

            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className="relative flex h-full w-full flex-col items-center justify-center gap-1"
                >
                  <span className="relative flex items-center justify-center">
                    {/* A soft halo behind the active tab reads faster than a dot */}
                    {active && (
                      <span aria-hidden className="absolute -inset-2 rounded-full bg-pulse/10" />
                    )}
                    <Icon
                      className={cn(
                        "relative transition-all duration-200",
                        active ? "size-6 text-pulse stroke-2" : "size-6 text-ink-muted stroke-[1.5]",
                      )}
                    />
                  </span>
                  <span
                    className={cn(
                      "text-[10px] font-semibold leading-none transition-colors",
                      active ? "text-pulse" : "text-ink-muted",
                    )}
                  >
                    {label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
