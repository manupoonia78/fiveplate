"use client";

import Link from "next/link";
import { Trophy, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

export function CompeteToggle({ active }: { active: "compete" | "ranks" }) {
  return (
    <div className="flex gap-1 bg-white border border-line rounded-full p-1 mb-4">
      <Tab href="/competitions" label="Compete" icon={<Trophy className="w-4 h-4"/>} active={active === "compete"}/>
      <Tab href="/leaderboard" label="Ranks" icon={<BarChart3 className="w-4 h-4"/>} active={active === "ranks"}/>
    </div>
  );
}

function Tab({ href, label, icon, active }: { href: string; label: string; icon: React.ReactNode; active: boolean }) {
  return (
    <Link href={href}
      className={cn(
        "flex-1 flex items-center justify-center gap-2 py-2 rounded-full text-sm font-semibold transition",
        active ? "bg-ink text-white" : "text-ink-muted hover:text-ink"
      )}>
      {icon} {label}
    </Link>
  );
}
