"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import MealCard, { MealForCard } from "@/components/MealCard";
import { Logo } from "@/components/Logo";
import { TodayStrip } from "@/components/TodayStrip";
import { Loader2, RefreshCw, Users, Globe } from "lucide-react";
import { cn } from "@/lib/utils";

const PULL_THRESHOLD = 70;   // px the user has to drag before refresh fires
const PULL_RESISTANCE = 0.5; // dampen the visual drag so it feels physical

export type FeedMe = {
  username: string;
  currentStreak: number;
  goals: { calories: number | null; protein: number | null };
};

type FeedFilter = "all" | "following";

export default function FeedClient({ me }: { me: FeedMe }) {
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [meals, setMeals] = useState<MealForCard[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Pull-to-refresh state. We track touchStartY only when the page is
  // already scrolled to the top — pulling mid-scroll shouldn't trigger.
  const touchStartY = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);

  const load = useCallback(async (mode: "init" | "more" | "refresh", f: FeedFilter = filter) => {
    if (mode !== "refresh" && loading) return;
    if (mode === "more" && !cursor) return;
    if (mode === "refresh") setRefreshing(true);
    else setLoading(true);
    try {
      const params = new URLSearchParams({ filter: f });
      if (mode === "more" && cursor) params.set("cursor", cursor);
      const res = await fetch(`/api/feed?${params}`, { cache: "no-store" });
      const data = await res.json();
      setMeals((m) => mode === "more" ? [...m, ...data.meals] : data.meals);
      setCursor(data.nextCursor);
      setDone(!data.nextCursor);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cursor, loading, filter]);

  useEffect(() => {
    load("init");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function switchFilter(f: FeedFilter) {
    if (f === filter) return;
    setFilter(f);
    setMeals([]);
    setCursor(null);
    setDone(false);
    load("init", f);
  }

  function onTouchStart(e: React.TouchEvent) {
    if (window.scrollY > 0 || refreshing) return;
    touchStartY.current = e.touches[0].clientY;
  }
  function onTouchMove(e: React.TouchEvent) {
    if (touchStartY.current == null) return;
    const dy = e.touches[0].clientY - touchStartY.current;
    if (dy <= 0) { setPullDistance(0); return; }
    setPullDistance(Math.min(120, dy * PULL_RESISTANCE));
  }
  function onTouchEnd() {
    if (touchStartY.current != null && pullDistance >= PULL_THRESHOLD) {
      load("refresh");
    }
    touchStartY.current = null;
    setPullDistance(0);
  }

  const pulling = pullDistance > 0;
  const triggered = pullDistance >= PULL_THRESHOLD;

  return (
    <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      {/* Pull-to-refresh indicator */}
      <div
        className="flex items-center justify-center overflow-hidden text-ink-faint transition-[height] duration-100"
        style={{ height: refreshing ? 56 : pullDistance }}
        aria-hidden={!pulling && !refreshing}
      >
        {refreshing ? (
          <Loader2 className="w-5 h-5 animate-spin text-pulse"/>
        ) : pulling ? (
          <RefreshCw
            className={`w-5 h-5 transition-transform ${triggered ? "text-pulse" : ""}`}
            style={{ transform: `rotate(${Math.min(360, pullDistance * 3)}deg)` }}
          />
        ) : null}
      </div>

      <div className="pt-2">
        {/* Your day, before everyone else's plates */}
        <TodayStrip username={me.username} streak={me.currentStreak} goals={me.goals} />

        {/* All ↔ Following toggle */}
        <div className="sticky top-14 z-20 -mx-4 px-4 bg-bg pb-3">
          <div className="flex gap-1.5 bg-surface border border-line rounded-full p-1 shadow-soft">
            {([
              { id: "all" as const, label: "Everyone", icon: Globe },
              { id: "following" as const, label: "Following", icon: Users },
            ]).map((t) => (
              <button key={t.id} onClick={() => switchFilter(t.id)}
                className={cn(
                  "flex-1 flex items-center justify-center gap-2 py-2 rounded-full text-sm font-semibold transition",
                  filter === t.id ? "bg-ink text-bg" : "text-ink-muted hover:text-ink"
                )}>
                <t.icon className="w-4 h-4"/> {t.label}
              </button>
            ))}
          </div>
        </div>

        {meals.length === 0 && !loading && !refreshing && (
          <div className="bg-surface rounded-2xl border border-line shadow-soft p-10 text-center">
            <div className="mx-auto mb-4 w-14">
              <Logo size={56} />
            </div>
            {filter === "following" ? (
              <>
                <p className="font-display font-semibold">Nothing from people you follow</p>
                <p className="text-ink-muted text-sm mt-1">
                  Follow a few plates from the Everyone tab and their meals will show up here.
                </p>
              </>
            ) : (
              <>
                <p className="font-display font-semibold">Your feed is quiet</p>
                <p className="text-ink-muted text-sm mt-1">
                  Log your first meal to start your body&apos;s data stream.
                </p>
              </>
            )}
          </div>
        )}

        {meals.map((m) => <MealCard key={m.id} meal={m as any}/>)}

        <div className="flex justify-center py-6">
          {loading && !refreshing && <Loader2 className="w-6 h-6 animate-spin text-ink-faint"/>}
          {!loading && !done && meals.length > 0 && (
            <button onClick={() => load("more")} className="btn-ghost">Load more</button>
          )}
          {done && meals.length > 0 && <div className="text-sm text-ink-faint">You're all caught up ✨</div>}
        </div>
      </div>
    </div>
  );
}
