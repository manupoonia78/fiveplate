"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import MealCard, { MealForCard } from "@/components/MealCard";
import { Loader2, RefreshCw } from "lucide-react";

const PULL_THRESHOLD = 70;   // px the user has to drag before refresh fires
const PULL_RESISTANCE = 0.5; // dampen the visual drag so it feels physical

export default function FeedPage() {
  const [meals, setMeals] = useState<MealForCard[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Pull-to-refresh state. We track touchStartY only when the page is
  // already scrolled to the top — pulling mid-scroll shouldn't trigger.
  const touchStartY = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);

  const load = useCallback(async (mode: "init" | "more" | "refresh") => {
    if (mode !== "refresh" && loading) return;
    if (mode === "more" && !cursor) return;
    if (mode === "refresh") setRefreshing(true);
    else setLoading(true);
    try {
      const params = new URLSearchParams({ filter: "all" });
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
  }, [cursor, loading]);

  useEffect(() => {
    load("init");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          <Loader2 className="w-5 h-5 animate-spin text-amber"/>
        ) : pulling ? (
          <RefreshCw
            className={`w-5 h-5 transition-transform ${triggered ? "text-amber" : ""}`}
            style={{ transform: `rotate(${Math.min(360, pullDistance * 3)}deg)` }}
          />
        ) : null}
      </div>

      <div className="pt-2">
        {meals.length === 0 && !loading && !refreshing && (
          <div className="bg-white rounded-2xl border border-line shadow-soft p-10 text-center">
            <div className="text-4xl mb-3">🍽️</div>
            <p className="text-ink-muted text-sm">
              No meals yet. Tap the camera to log your first one.
            </p>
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
