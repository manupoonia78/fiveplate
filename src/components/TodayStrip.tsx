"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Flame } from "lucide-react";

/*
 * The feed's opening frame: your day at a glance — three ring gauges over the
 * body's key intake channels, straight from today's logs. Tapping through
 * lands on the Body console where the full model lives.
 */

type Totals = { calories: number; protein: number; fiber: number };

export function TodayStrip({
  username, streak, goals,
}: {
  username: string;
  streak: number;
  goals: { calories: number | null; protein: number | null };
}) {
  const [totals, setTotals] = useState<Totals | null>(null);

  useEffect(() => {
    fetch(`/api/users/${username}/nutrition?period=day`)
      .then((r) => r.json())
      .then((d) => setTotals({
        calories: d.totals?.calories ?? 0,
        protein: d.totals?.protein ?? 0,
        fiber: d.totals?.fiber ?? 0,
      }))
      .catch(() => setTotals({ calories: 0, protein: 0, fiber: 0 }));
  }, [username]);

  const rings = [
    { label: "Energy", value: totals?.calories ?? 0, target: goals.calories ?? 2000, unit: "kcal", color: "rgb(var(--amber))", track: "rgb(var(--amber) / .15)" },
    { label: "Protein", value: totals?.protein ?? 0, target: goals.protein ?? 120, unit: "g", color: "rgb(var(--forest))", track: "rgb(var(--forest) / .15)" },
    { label: "Fiber", value: totals?.fiber ?? 0, target: 30, unit: "g", color: "rgb(var(--pulse))", track: "rgb(var(--pulse) / .15)" },
  ];

  return (
    <Link
      href="/body"
      className="card relative mb-4 block overflow-hidden p-4 transition hover:shadow-lift"
    >
      {/* Soft aurora so the feed opens with colour, not grey */}
      <div aria-hidden className="pointer-events-none absolute -top-14 -right-10 h-44 w-44 rounded-full bg-pulse/10 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-8 h-40 w-40 rounded-full bg-plum/10 blur-3xl" />

      <div className="relative flex items-center justify-between">
        <div>
          <p className="readout-label">Today · live</p>
          <p className="mt-0.5 font-display text-lg font-semibold leading-tight">Your body, so far</p>
        </div>
        <div className="flex items-center gap-2">
          {streak > 0 && (
            <span className="pill-amber tnum"><Flame className="h-3 w-3" /> {streak}d</span>
          )}
          <span className="flex items-center gap-0.5 text-xs font-semibold text-pulse">
            Body <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>

      <div className="relative mt-3 grid grid-cols-3 gap-2">
        {rings.map((r) => (
          <Ring key={r.label} {...r} loading={totals === null} />
        ))}
      </div>
    </Link>
  );
}

function Ring({
  label, value, target, unit, color, track, loading,
}: {
  label: string; value: number; target: number; unit: string;
  color: string; track: string; loading: boolean;
}) {
  const R = 24;
  const C = 2 * Math.PI * R;
  const pct = Math.max(0, Math.min(1, value / Math.max(1, target)));
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-bg px-2.5 py-2">
      <svg viewBox="0 0 60 60" className="h-11 w-11 shrink-0 -rotate-90">
        <circle cx="30" cy="30" r={R} fill="none" stroke={track} strokeWidth="6" />
        <circle
          cx="30" cy="30" r={R} fill="none" stroke={color} strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={loading ? C : C * (1 - pct)}
          style={{ transition: "stroke-dashoffset .8s cubic-bezier(.22,1,.36,1)" }}
        />
      </svg>
      <div className="min-w-0">
        <p className="tnum font-display text-sm font-bold leading-none" style={{ color }}>
          {loading ? "–" : Math.round(value)}
          <span className="ml-0.5 text-[9px] font-semibold text-ink-faint">{unit}</span>
        </p>
        <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">
          {label} · {Math.round(target)}
        </p>
      </div>
    </div>
  );
}
