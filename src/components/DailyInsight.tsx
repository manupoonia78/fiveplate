"use client";

import { useEffect, useState } from "react";
import { Sparkles, X, Check, Loader2, RefreshCw, AlertTriangle, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

type Action = { title: string; detail?: string };
type Insight = {
  headline: string;
  body: string;
  actions: Action[];
  metric?: { label: string; value: string };
  mood: "celebrate" | "nudge" | "warn";
  generatedAt: string;
  source: "ai" | "fallback";
};

const MOOD_THEME: Record<Insight["mood"], { gradient: string; ring: string; chip: string; icon: React.ReactNode; label: string }> = {
  celebrate: {
    gradient: "linear-gradient(135deg, rgb(var(--forest)) 0%, #0B0F12 100%)",
    ring: "ring-forest/30",
    chip: "bg-forest-light text-forest",
    icon: <TrendingUp className="w-4 h-4"/>,
    label: "Trending up",
  },
  nudge: {
    gradient: "linear-gradient(135deg, rgb(var(--pulse)) 0%, rgb(var(--pulse-2)) 130%)",
    ring: "ring-pulse/30",
    chip: "bg-pulse-light text-pulse",
    icon: <Sparkles className="w-4 h-4"/>,
    label: "Today's reading",
  },
  warn: {
    gradient: "linear-gradient(135deg, rgb(var(--terra)) 0%, #0B0F12 100%)",
    ring: "ring-terra/30",
    chip: "bg-terra-light text-terra",
    icon: <AlertTriangle className="w-4 h-4"/>,
    label: "Pattern detected",
  },
};

export function DailyInsight() {
  const [insight, setInsight] = useState<Insight | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  async function load() {
    setLoading(true); setError(null);
    try {
      const r = await fetch("/api/users/me/insight");
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "failed");
      setInsight(d.insight);
    } catch (e) {
      setError(e instanceof Error ? e.message : "failed");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  // Lock background scroll while modal is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  if (loading) {
    return (
      <div className="rounded-2xl p-4 mb-4 border border-line bg-surface shadow-soft flex items-center gap-3">
        <Loader2 className="w-4 h-4 animate-spin text-pulse"/>
        <span className="text-sm text-ink-muted">Reading your body&apos;s week…</span>
      </div>
    );
  }
  if (error || !insight) {
    return (
      <button onClick={load}
        className="w-full rounded-2xl p-4 mb-4 border border-line bg-surface text-left shadow-soft flex items-center gap-3 hover:shadow-md transition">
        <RefreshCw className="w-4 h-4 text-pulse"/>
        <span className="text-sm text-ink-muted">Couldn't load your insight — tap to retry.</span>
      </button>
    );
  }

  const theme = MOOD_THEME[insight.mood];

  return (
    <>
      <button onClick={() => setOpen(true)}
        className={cn(
          "w-full rounded-2xl p-4 mb-4 text-left text-white relative overflow-hidden shadow-soft active:scale-[0.99] transition ring-1",
          theme.ring
        )}
        style={{ background: theme.gradient }}>
        <div aria-hidden className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-white/10 blur-2xl"/>
        <div className="relative">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold opacity-90">
            {theme.icon} {theme.label}
          </div>
          <div className="font-display text-lg font-bold leading-snug mt-1.5 line-clamp-2">
            {insight.headline}
          </div>
          <div className="flex items-center justify-between mt-2.5">
            {insight.metric ? (
              <div className="text-[11px] bg-white/15 backdrop-blur rounded-full px-2.5 py-1 font-semibold">
                <span className="opacity-80 uppercase tracking-wider text-[9px] mr-1">{insight.metric.label}</span>
                {insight.metric.value}
              </div>
            ) : <span/>}
            <span className="text-[11px] font-semibold opacity-90">Tap to read →</span>
          </div>
        </div>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm grid place-items-end sm:place-items-center p-0 sm:p-6"
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="bg-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-line shadow-soft max-h-[92vh] overflow-y-auto animate-[slideUp_240ms_ease-out]">
            {/* Sheet handle on mobile */}
            <div className="sm:hidden pt-2 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-line"/>
            </div>

            {/* Mood-colored header */}
            <div className="relative text-white p-5 sm:rounded-t-3xl overflow-hidden" style={{ background: theme.gradient }}>
              <div aria-hidden className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-white/10 blur-2xl"/>
              <button onClick={() => setOpen(false)}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/15 backdrop-blur grid place-items-center hover:bg-white/25"
                aria-label="Close">
                <X className="w-4 h-4"/>
              </button>
              <div className="relative">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold opacity-90">
                  {theme.icon} {theme.label}
                </div>
                <h2 className="font-display text-2xl font-bold leading-tight mt-1.5">{insight.headline}</h2>
                {insight.metric && (
                  <div className="inline-flex items-center gap-2 text-xs bg-white/15 backdrop-blur rounded-full px-3 py-1.5 font-semibold mt-3">
                    <span className="opacity-80 uppercase tracking-wider text-[9px]">{insight.metric.label}</span>
                    <span>{insight.metric.value}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="p-5 space-y-5">
              <p className="text-sm text-ink leading-relaxed">{insight.body}</p>

              {insight.actions.length > 0 && (
                <div>
                  <div className="text-[10px] text-ink-faint uppercase font-semibold tracking-wider mb-2">Try this</div>
                  <ul className="space-y-2">
                    {insight.actions.map((a, i) => (
                      <li key={i} className="flex gap-3 bg-bg rounded-xl p-3">
                        <div className={cn("w-6 h-6 rounded-full grid place-items-center shrink-0 mt-0.5", theme.chip)}>
                          <Check className="w-3.5 h-3.5"/>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-semibold leading-snug">{a.title}</div>
                          {a.detail && <div className="text-xs text-ink-muted mt-0.5">{a.detail}</div>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-between pt-1 border-t border-line text-[11px] text-ink-faint">
                <span>Refreshes daily · only you see this</span>
                {insight.source === "fallback" && <span className="italic">offline tip</span>}
              </div>
            </div>
          </div>
        </div>
      )}

      <style jsx global>{`
        @keyframes slideUp {
          from { transform: translateY(16px); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
      `}</style>
    </>
  );
}
