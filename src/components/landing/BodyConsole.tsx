import { Activity, AlertTriangle, Droplets, Flame, Moon, Utensils } from "lucide-react";

/*
 * The hero visual: a mock of the "live feed of your body" console.
 * Deliberately rendered on a constant graphite slab in both themes — luminous
 * data on near-black is the product's identity, and it must not invert.
 */

const MACROS = [
  { label: "Protein", value: 96, target: 140, unit: "g", bar: "#3EC89B" },
  { label: "Fiber", value: 9, target: 30, unit: "g", bar: "#F87160", warn: true },
  { label: "Carbs", value: 182, target: 220, unit: "g", bar: "#F5B342" },
  { label: "Fat", value: 54, target: 70, unit: "g", bar: "#A78BFA" },
];

// A plausible six-month LDL series (mg/dL), plotted right-to-left oldest-first.
const LDL = [118, 124, 121, 131, 138, 148];

export function BodyConsole() {
  const w = 220;
  const h = 56;
  const min = Math.min(...LDL) - 8;
  const max = Math.max(...LDL) + 8;
  const pts = LDL.map((v, i) => {
    const x = (i / (LDL.length - 1)) * w;
    const y = h - ((v - min) / (max - min)) * h;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  return (
    <div className="relative mx-auto w-full max-w-[460px]">
      {/* Ambient glow behind the console */}
      <div
        aria-hidden
        className="absolute -inset-8 -z-10 rounded-[3rem] opacity-40 blur-3xl"
        style={{ background: "radial-gradient(ellipse at 50% 30%, rgba(52,211,153,.35), rgba(34,211,238,.15) 55%, transparent 75%)" }}
      />

      <div className="overflow-hidden rounded-[2rem] bg-[#0B0F12] shadow-pop ring-1 ring-white/10">
        {/* Console header */}
        <div className="flex items-center justify-between border-b border-white/[.07] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.22em] text-white/60">
              Live · Body feed
            </span>
          </div>
          <span className="font-mono text-[10px] text-white/35">Day 214 of tracking</span>
        </div>

        <div className="space-y-3 p-4">
          {/* ECG strip */}
          <div className="relative overflow-hidden rounded-xl bg-white/[.03] px-4 py-3 ring-1 ring-white/[.06]">
            <svg viewBox="0 0 460 44" className="h-9 w-full" preserveAspectRatio="none" aria-hidden>
              <path
                d="M0 24 H70 L84 24 L92 8 L100 38 L108 20 L116 24 H180 L194 24 L202 10 L210 36 L218 21 L226 24 H300 L314 24 L322 7 L330 39 L338 20 L346 24 H460"
                fill="none"
                stroke="url(#ecg)"
                strokeWidth="1.6"
                pathLength={600}
                strokeDasharray={600}
                className="animate-ecg-draw"
                style={{ ["--ecg-length" as string]: "600" }}
              />
              <defs>
                <linearGradient id="ecg" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#34D399" />
                  <stop offset="1" stopColor="#22D3EE" />
                </linearGradient>
              </defs>
            </svg>
            <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-white/40">
              <span>Resting HR 58 bpm</span>
              <span className="text-emerald-300/80">HRV 74 ms ↑</span>
            </div>
          </div>

          {/* Vitals row — sleep / burn / movement, pulled from the wearable */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { icon: Moon, tint: "text-violet-300", label: "Sleep", value: "7h 12m", sub: "Apple Health" },
              { icon: Flame, tint: "text-amber-300", label: "Burned", value: "2,340", sub: "kcal today" },
              { icon: Activity, tint: "text-cyan-300", label: "Steps", value: "9,412", sub: "82 min active" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl bg-white/[.03] p-3 ring-1 ring-white/[.06]">
                <s.icon className={`h-3.5 w-3.5 ${s.tint}`} />
                <p className="tnum mt-1.5 font-display text-base font-semibold text-white">{s.value}</p>
                <p className="font-mono text-[9px] uppercase tracking-widest text-white/35">{s.sub}</p>
              </div>
            ))}
          </div>

          {/* Intake — today's meals rolled into macro bars */}
          <div className="rounded-xl bg-white/[.03] p-4 ring-1 ring-white/[.06]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Utensils className="h-3.5 w-3.5 text-emerald-300" />
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">
                  Intake · 3 meals logged
                </span>
              </div>
              <span className="tnum font-mono text-[10px] text-white/40">1,780 kcal</span>
            </div>
            <div className="mt-3 space-y-2">
              {MACROS.map((m) => (
                <div key={m.label} className="flex items-center gap-2.5">
                  <span className="w-12 font-mono text-[10px] text-white/45">{m.label}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[.07]">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, (m.value / m.target) * 100)}%`, background: m.bar }}
                    />
                  </div>
                  <span className={`tnum w-16 text-right font-mono text-[10px] ${m.warn ? "text-[#F87160]" : "text-white/45"}`}>
                    {m.value}/{m.target}{m.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Bloodwork — quarterly panel trend */}
          <div className="flex gap-4 rounded-xl bg-white/[.03] p-4 ring-1 ring-white/[.06]">
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <Droplets className="h-3.5 w-3.5 text-rose-300" />
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">
                  Lipid panel · Q2 upload
                </span>
              </div>
              <p className="tnum mt-2 font-display text-2xl font-semibold text-white">
                148 <span className="text-xs font-medium text-white/40">mg/dL LDL</span>
              </p>
              <p className="font-mono text-[10px] text-rose-300/90">above optimal &lt;100 · rising 3 quarters</p>
            </div>
            <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-24 self-center" preserveAspectRatio="none" aria-hidden>
              <polyline points={pts} fill="none" stroke="#FB7185" strokeWidth="2" strokeLinejoin="round" />
              {LDL.map((v, i) => {
                const x = (i / (LDL.length - 1)) * w;
                const y = h - ((v - min) / (max - min)) * h;
                return <circle key={i} cx={x} cy={y} r="2.5" fill="#FB7185" />;
              })}
            </svg>
          </div>

          {/* The payoff: a prediction, not a stat */}
          <div className="rounded-xl bg-gradient-to-br from-emerald-400/[.12] to-cyan-400/[.06] p-4 ring-1 ring-emerald-300/25">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-200/80">
                Forecast · 7-day pattern
              </span>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-white/85">
              Fiber has averaged <strong className="text-white">9g/day for 7 days</strong> — a third of
              your target. With LDL already rising, this pattern projects further drift by your next
              panel. Two legume-based meals this week reverses the trend.
            </p>
          </div>
        </div>
      </div>

      {/* Floating chips reinforce "many sources, one model" */}
      <div className="absolute -left-4 top-24 hidden animate-float rounded-xl bg-[#11161A] px-3 py-2 shadow-pop ring-1 ring-white/10 sm:block">
        <p className="font-mono text-[9px] uppercase tracking-widest text-white/40">Synced</p>
        <p className="text-xs font-semibold text-white"> Apple Health</p>
      </div>
      <div className="absolute -right-5 top-1/2 hidden animate-float rounded-xl bg-[#11161A] px-3 py-2 shadow-pop ring-1 ring-white/10 [animation-delay:1.8s] sm:block">
        <p className="font-mono text-[9px] uppercase tracking-widest text-white/40">Parsed</p>
        <p className="text-xs font-semibold text-white">🩸 Blood panel PDF</p>
      </div>
    </div>
  );
}
