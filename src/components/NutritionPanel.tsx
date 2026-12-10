"use client";

import { useEffect, useState } from "react";
import { Loader2, Share2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { ShareOverlayModal } from "./ShareOverlayModal";

type Period = "day" | "week" | "month";

type Day = { date: string; calories: number; protein: number; carbs: number; fat: number; meals: number };

type Stats = {
  period: Period;
  totals: { calories: number; protein: number; carbs: number; fat: number; fiber: number; sugar: number; sodium: number };
  avgPerDay: { calories: number; protein: number; carbs: number; fat: number } | null;
  activeDays: number;
  daysInPeriod: number;
  mealCount: number;
  days: Day[];
};

const TABS: { id: Period; label: string }[] = [
  { id: "day", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
];

// `isMe` gates the share flow — sharing someone else's nutrition data from
// their profile is not a thing; only the owner can export their own stats.
export function NutritionPanel({ username, isMe = false }: { username: string; isMe?: boolean }) {
  const [period, setPeriod] = useState<Period>("week");
  const [data, setData] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/users/${username}/nutrition?period=${period}`)
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [period, username]);

  return (
    <div className="bg-surface rounded-2xl border border-line shadow-soft p-4 mb-4">
      <div className="flex items-center justify-between mb-3 gap-2">
        <div className="font-semibold text-sm">Nutrition</div>
        <div className="flex items-center gap-1.5">
          <div className="flex gap-1 bg-bg rounded-full p-0.5">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => setPeriod(t.id)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-[11px] font-semibold transition",
                  period === t.id ? "bg-surface shadow-soft text-ink" : "text-ink-muted hover:text-ink"
                )}>
                {t.label}
              </button>
            ))}
          </div>
          {isMe && (
            <button
              onClick={() => setShareOpen(true)}
              disabled={!data || data.mealCount === 0}
              aria-label="Share to Instagram"
              className="w-7 h-7 grid place-items-center rounded-full bg-bg text-ink-muted hover:text-ink hover:bg-line disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Share2 className="w-3.5 h-3.5"/>
            </button>
          )}
        </div>
      </div>

      {isMe && (
        <ShareOverlayModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          stats={data}
          username={username}
        />
      )}

      {loading && (
        <div className="py-8 text-center"><Loader2 className="w-5 h-5 animate-spin mx-auto text-ink-faint"/></div>
      )}

      {!loading && data && (
        data.mealCount === 0 ? (
          <div className="py-6 text-center text-sm text-ink-muted">
            No meals logged this {period === "day" ? "day" : period === "week" ? "week" : "month"} yet.
          </div>
        ) : (
          <>
            {/* Totals */}
            <div className="flex items-baseline gap-2 mb-1">
              <span className="font-display text-3xl font-bold text-amber">{Math.round(data.totals.calories).toLocaleString()}</span>
              <span className="text-xs text-ink-faint uppercase font-semibold">kcal total</span>
            </div>
            <div className="text-xs text-ink-muted mb-3">
              {data.mealCount} {data.mealCount === 1 ? "meal" : "meals"}
              {data.avgPerDay && period !== "day" && (
                <> · {Math.round(data.avgPerDay.calories).toLocaleString()} kcal/day avg over {data.activeDays} active {data.activeDays === 1 ? "day" : "days"}</>
              )}
            </div>

            {/* Macro split */}
            <MacroBar
              protein={data.totals.protein}
              carbs={data.totals.carbs}
              fat={data.totals.fat}
            />

            <div className="grid grid-cols-3 gap-2 mt-3">
              <MacroStat v={data.totals.protein} label="protein" c="rgb(var(--forest))" bg="bg-forest-light"/>
              <MacroStat v={data.totals.carbs}   label="carbs"   c="rgb(var(--terra))"  bg="bg-terra-light"/>
              <MacroStat v={data.totals.fat}     label="fat"     c="rgb(var(--plum))"   bg="bg-plum-light"/>
            </div>

            {/* Sub stats */}
            {(data.totals.fiber > 0 || data.totals.sugar > 0 || data.totals.sodium > 0) && (
              <div className="grid grid-cols-3 gap-2 mt-2 text-center">
                <SubStat label="Fiber" v={`${Math.round(data.totals.fiber)}g`}/>
                <SubStat label="Sugar" v={`${Math.round(data.totals.sugar)}g`}/>
                <SubStat label="Sodium" v={`${Math.round(data.totals.sodium / 1000 * 10) / 10}g`}/>
              </div>
            )}

            {/* Daily chart for week/month */}
            {period !== "day" && data.days.length > 1 && (
              <div className="mt-4">
                <div className="readout-label mb-2">Daily calories</div>
                <DailyChart days={data.days}/>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}

function MacroBar({ protein, carbs, fat }: { protein: number; carbs: number; fat: number }) {
  const pCal = protein * 4, cCal = carbs * 4, fCal = fat * 9;
  const total = pCal + cCal + fCal || 1;
  const pPct = (pCal / total) * 100;
  const cPct = (cCal / total) * 100;
  const fPct = (fCal / total) * 100;
  return (
    <div>
      <div className="flex h-2 rounded-full overflow-hidden bg-elevated">
        <div className="bg-forest" style={{ width: `${pPct}%` }}/>
        <div className="bg-terra" style={{ width: `${cPct}%` }}/>
        <div className="bg-plum" style={{ width: `${fPct}%` }}/>
      </div>
      <div className="flex justify-between text-[10px] uppercase font-semibold tracking-wider mt-1.5">
        <span className="text-forest">{Math.round(pPct)}% P</span>
        <span className="text-terra">{Math.round(cPct)}% C</span>
        <span className="text-plum">{Math.round(fPct)}% F</span>
      </div>
    </div>
  );
}

function MacroStat({ v, label, c, bg }: { v: number; label: string; c: string; bg: string }) {
  return (
    <div className={`rounded-xl ${bg} py-2 text-center`}>
      <div className="font-bold text-base" style={{ color: c }}>{Math.round(v)}g</div>
      <div className="text-[10px] uppercase font-semibold tracking-wider" style={{ color: c, opacity: 0.7 }}>{label}</div>
    </div>
  );
}

function SubStat({ label, v }: { label: string; v: string }) {
  return (
    <div className="rounded-xl bg-bg py-1.5 text-center">
      <div className="font-bold text-sm">{v}</div>
      <div className="text-[10px] text-ink-faint uppercase font-semibold">{label}</div>
    </div>
  );
}

function DailyChart({ days }: { days: Day[] }) {
  const W = 320, H = 100, PAD_X = 8, PAD_Y = 12;
  const max = Math.max(1, ...days.map((d) => d.calories));
  const today = new Date().toISOString().slice(0, 10);
  const n = days.length;
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const xAt = (i: number) =>
    n === 1 ? W / 2 : PAD_X + (i / (n - 1)) * (W - PAD_X * 2);
  const yAt = (v: number) => H - PAD_Y - (v / max) * (H - PAD_Y * 2);

  const points = days.map((d, i) => ({ x: xAt(i), y: yAt(d.calories), d }));
  const linePath = smoothPath(points.map((p) => [p.x, p.y]));
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${H - PAD_Y} L ${points[0].x} ${H - PAD_Y} Z`;
  const labelIdxs = uniqueIdxs([0, days.findIndex((d) => d.date === today), n - 1, Math.floor(n / 2)], n);

  // Map cursor x (in viewBox coordinates) to nearest data point index.
  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const xViewBox = ((e.clientX - rect.left) / rect.width) * W;
    let nearest = 0;
    let minDist = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(xAt(i) - xViewBox);
      if (d < minDist) { minDist = d; nearest = i; }
    }
    setHoverIdx(nearest);
  }

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;
  const hoveredDay = hoverIdx !== null ? days[hoverIdx] : null;

  // Tooltip x in % so it can use CSS positioning. Flip side near the right edge.
  const tooltipLeftPct = hovered ? (hovered.x / W) * 100 : 0;
  const tooltipFlip = tooltipLeftPct > 70;

  return (
    <div className="w-full relative">
      <svg
        viewBox={`0 0 ${W} ${H + 14}`}
        preserveAspectRatio="none"
        className="w-full h-28 overflow-visible touch-none cursor-crosshair"
        role="img"
        aria-label="Daily calorie intake line chart"
        onPointerMove={onMove}
        onPointerLeave={() => setHoverIdx(null)}
      >
        {/* Theme colours come through Tailwind fill-/stroke- utilities, which
            compile to real CSS rules — var() inside SVG presentation
            attributes is far less reliable across browsers. */}
        <defs>
          <linearGradient id="np-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: "rgb(var(--amber))" }} stopOpacity="0.25"/>
            <stop offset="100%" style={{ stopColor: "rgb(var(--amber))" }} stopOpacity="0"/>
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75].map((p) => (
          <line key={p} x1={PAD_X} x2={W - PAD_X}
            y1={PAD_Y + p * (H - PAD_Y * 2)} y2={PAD_Y + p * (H - PAD_Y * 2)}
            className="stroke-ink/10" strokeDasharray="2 4"/>
        ))}

        {/* Hover guide line */}
        {hovered && (
          <line x1={hovered.x} x2={hovered.x} y1={PAD_Y} y2={H - PAD_Y}
            className="stroke-amber" strokeOpacity="0.35" strokeDasharray="3 3"/>
        )}

        <path d={areaPath} fill="url(#np-area)"/>
        <path d={linePath} fill="none" className="stroke-amber" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>

        {/* Points */}
        {points.map((p, i) => {
          const isToday = days[i].date === today;
          const hadMeal = days[i].calories > 0;
          const isHover = i === hoverIdx;
          return (
            <g key={days[i].date}>
              {(isToday && !isHover) && <circle cx={p.x} cy={p.y} r={6} className="fill-amber" opacity="0.18"/>}
              {isHover && <circle cx={p.x} cy={p.y} r={7} className="fill-amber" opacity="0.25"/>}
              <circle
                cx={p.x} cy={p.y}
                r={isHover ? 4 : isToday ? 3.5 : hadMeal ? 2.5 : 1.5}
                className={`${hadMeal ? "fill-amber" : "fill-ink-faint"} stroke-surface`}
                strokeWidth={isHover ? 2 : 1}
              />
            </g>
          );
        })}
      </svg>

      {/* X-axis labels */}
      <div className="relative h-3 -mt-1">
        {labelIdxs.map((i) => {
          const date = new Date(days[i].date);
          const isToday = days[i].date === today;
          const left = (xAt(i) / W) * 100;
          return (
            <span key={i}
              className={cn(
                "absolute -translate-x-1/2 text-[9px]",
                isToday ? "text-amber font-bold" : "text-ink-faint"
              )}
              style={{ left: `${left}%` }}>
              {isToday ? "today" : `${date.toLocaleString("en", { month: "short" })} ${date.getDate()}`}
            </span>
          );
        })}
      </div>

      {/* Hover tooltip */}
      {hovered && hoveredDay && (
        <div
          className="pointer-events-none absolute -top-3 z-10 px-2.5 py-1.5 rounded-lg bg-ink text-bg shadow-lg whitespace-nowrap"
          style={{
            left: `${tooltipLeftPct}%`,
            transform: tooltipFlip ? "translate(-100%, -100%)" : "translate(0%, -100%)",
          }}
        >
          <div className="text-[10px] text-white/60 uppercase tracking-wider font-semibold">
            {new Date(hoveredDay.date).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" })}
          </div>
          <div className="text-sm font-bold text-amber">
            {Math.round(hoveredDay.calories).toLocaleString()} <span className="text-[10px] text-white/70 font-medium">kcal</span>
          </div>
          <div className="text-[10px] text-white/60">
            {hoveredDay.meals} {hoveredDay.meals === 1 ? "meal" : "meals"}
            {hoveredDay.calories > 0 && (
              <> · {Math.round(hoveredDay.protein)}P / {Math.round(hoveredDay.carbs)}C / {Math.round(hoveredDay.fat)}F</>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function smoothPath(pts: number[][]) {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;
  const tension = 0.35;
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) * tension * 0.5;
    const c1y = p1[1] + (p2[1] - p0[1]) * tension * 0.5;
    const c2x = p2[0] - (p3[0] - p1[0]) * tension * 0.5;
    const c2y = p2[1] - (p3[1] - p1[1]) * tension * 0.5;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

function uniqueIdxs(arr: number[], n: number) {
  const set = new Set<number>();
  for (const i of arr) if (i >= 0 && i < n) set.add(i);
  return Array.from(set).sort((a, b) => a - b);
}
