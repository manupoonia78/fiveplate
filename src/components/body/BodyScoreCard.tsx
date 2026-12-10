"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Activity, AlertTriangle, Eye, Info, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

// Body Score hero + correlation "Patterns" — the two faces of the
// prediction engine. Score is the number you chase; patterns are the
// receipts: intake joined against your actual bloodwork.

type Component = { key: string; label: string; score: number; weight: number; note: string };
type Score = { score: number; label: string; provisional: boolean; components: Component[] };
type Finding = {
  id: string; severity: "flag" | "watch" | "info";
  title: string; detail: string;
  metric?: { label: string; value: string };
  basis: string;
};

const SEVERITY_META: Record<Finding["severity"], { chip: string; icon: typeof Info; label: string }> = {
  flag:  { chip: "bg-terra-light text-terra",   icon: AlertTriangle, label: "Flag" },
  watch: { chip: "bg-amber-light text-amber",   icon: Eye,           label: "Watch" },
  info:  { chip: "bg-pulse-light text-pulse",   icon: Info,          label: "Note" },
};

const COMPONENT_COLOR: Record<string, string> = {
  fiber: "--pulse", protein: "--forest", hydration: "--pulse-2",
  lipids: "--terra", consistency: "--amber",
};

function scoreColor(score: number) {
  if (score >= 85) return "#34D399";
  if (score >= 70) return "#22D3EE";
  if (score >= 50) return "#E89B3A";
  return "#E66B47";
}

export function BodyScoreCard() {
  const [data, setData] = useState<{ bodyScore: Score; correlations: Finding[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    fetch("/api/users/me/body")
      .then((r) => r.json())
      .then((d) => { if (d.bodyScore) setData(d); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="card p-4 flex items-center gap-3">
        <Loader2 className="w-4 h-4 animate-spin text-pulse"/>
        <span className="text-sm text-ink-muted">Computing your Body Score…</span>
      </div>
    );
  }
  if (!data) return null;

  const s = data.bodyScore;
  const color = scoreColor(s.score);

  return (
    <div className="space-y-4">
      {/* Score hero — graphite console slab, same identity as the figure */}
      <div className="relative overflow-hidden rounded-3xl bg-[#0B0F12] shadow-pop ring-1 ring-white/10 p-5">
        <div aria-hidden className="absolute -top-16 -right-10 w-56 h-56 rounded-full opacity-20 blur-3xl"
          style={{ background: `radial-gradient(circle, ${color}, transparent 70%)` }}/>
        <div className="relative flex items-center gap-5">
          <Gauge score={s.score} color={color}/>
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[10px] font-medium uppercase tracking-[0.22em] text-white/50">
              Body Score
            </div>
            <div className="font-display text-xl font-bold text-white mt-0.5">{s.label}</div>
            <p className="text-xs text-white/60 mt-1 leading-relaxed">
              {s.provisional
                ? "Provisional — lipids run on a neutral prior until your first blood panel."
                : "Fiber, protein, lipids and consistency — one number for the whole model."}
            </p>
            <button onClick={() => setExpanded((e) => !e)}
              className="mt-2 text-[11px] font-semibold text-white/70 hover:text-white transition">
              {expanded ? "Hide breakdown ↑" : "See breakdown ↓"}
            </button>
          </div>
        </div>

        {expanded && (
          <div className="relative mt-4 space-y-2.5">
            {s.components.map((c) => (
              <div key={c.key}>
                <div className="flex items-baseline justify-between text-[11px]">
                  <span className="font-semibold text-white/80">{c.label}</span>
                  <span className="tnum font-bold text-white">{c.score}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full transition-[width] duration-700 ease-out"
                    style={{ width: `${c.score}%`, background: `rgb(var(${COMPONENT_COLOR[c.key] ?? "--pulse"}))` }}/>
                </div>
                <div className="text-[10px] text-white/45 mt-0.5">{c.note}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Patterns — the correlation engine's findings */}
      {data.correlations.length > 0 && (
        <div className="card overflow-hidden">
          <div className="border-b border-line px-4 py-3 flex items-center gap-2">
            <Activity className="w-4 h-4 text-pulse"/>
            <div>
              <h2 className="font-semibold text-sm">Patterns</h2>
              <p className="text-xs text-ink-muted">Your intake, joined against your bloodwork</p>
            </div>
          </div>
          {data.correlations.map((f) => {
            const meta = SEVERITY_META[f.severity];
            const Icon = meta.icon;
            return (
              <div key={f.id} className="px-4 py-3 border-b border-line last:border-0">
                <div className="flex items-start gap-2.5">
                  <span className={cn("mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg", meta.chip)}>
                    <Icon className="h-3.5 w-3.5"/>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold leading-snug">{f.title}</span>
                      <span className={cn("pill text-[9px]", meta.chip)}>{meta.label}</span>
                    </div>
                    <p className="text-xs text-ink-muted mt-1 leading-relaxed">{f.detail}</p>
                    {f.metric && (
                      <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-bg px-2.5 py-1 text-[10px] font-semibold">
                        <span className="uppercase tracking-wider text-ink-faint">{f.metric.label}</span>
                        <span className="tnum">{f.metric.value}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          <div className="px-4 py-2.5 bg-bg text-[10px] text-ink-faint">
            Rules over your real data — updated daily. More panels → sharper patterns.{" "}
            <Link href="/body/labs" className="text-pulse font-semibold hover:underline">Upload a panel</Link>
          </div>
        </div>
      )}
    </div>
  );
}

/* Animated ring gauge with count-up. */
function Gauge({ score, color }: { score: number; color: string }) {
  const R = 34;
  const C = 2 * Math.PI * R;
  const [shown, setShown] = useState(0);
  const raf = useRef<number>(0);

  useEffect(() => {
    const start = performance.now();
    const dur = 900;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(score * eased));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [score]);

  return (
    <div className="relative w-24 h-24 shrink-0">
      <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
        <circle cx="40" cy="40" r={R} stroke="rgba(255,255,255,0.10)" strokeWidth="7" fill="none"/>
        <circle cx="40" cy="40" r={R} stroke={color} strokeWidth="7" fill="none"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - shown / 100)}
          style={{ filter: `drop-shadow(0 0 6px ${color}66)` }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div className="text-center">
          <div className="tnum font-display font-extrabold text-2xl leading-none text-white">{shown}</div>
          <div className="font-mono text-[8px] tracking-[0.2em] text-white/50 mt-0.5">/ 100</div>
        </div>
      </div>
    </div>
  );
}
