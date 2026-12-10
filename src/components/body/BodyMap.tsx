"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity, Brain, Coffee, Droplets, Dumbbell, Flame, HeartPulse, Loader2,
  Stethoscope, Utensils, Watch, Wheat,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DailyInsight } from "@/components/DailyInsight";
import { BodyScoreCard } from "@/components/body/BodyScoreCard";

/*
 * The Body console — the app's answer to "what is all this data for?".
 * A holographic figure with one glowing node per system. Nodes light up from
 * real logged data (meals, coffee); systems that need a wearable or a blood
 * panel render as dormant until their stream connects.
 */

type Period = "day" | "week";

type Totals = {
  calories: number; protein: number; carbs: number; fat: number;
  fiber: number; sugar: number; sodium: number;
};

type Me = {
  username: string;
  trackingDays: number;
  goals: { calories: number | null; protein: number | null; carbs: number | null; fat: number | null };
};

type NodeId = "brain" | "heart" | "core" | "gut" | "muscle" | "blood";

type NodeStatus = "low" | "ok" | "high" | "off";

type NodeReading = {
  id: NodeId;
  name: string;
  system: string;
  icon: typeof Brain;
  color: string;      // rgb triplet var name, e.g. "--plum"
  value: number | null;
  unit: string;
  target: number;
  targetKind: "goal" | "limit";
  status: NodeStatus;
  detail: string;     // physician-agent explanation
  dormant?: { reason: string; cta: string };
  href?: { to: string; label: string };
  cx: number;
  cy: number;
};

type LabMarker = {
  key: string; label: string; value: number; unit: string;
  refLow: number | null; refHigh: number | null; status: string;
};
type LabPanel = {
  id: string; takenAt: string; summary: string | null; markers: LabMarker[];
};

const STATUS_META: Record<NodeStatus, { label: string; cls: string }> = {
  low:  { label: "Below target", cls: "bg-amber-light text-amber" },
  ok:   { label: "On track", cls: "bg-forest-light text-forest" },
  high: { label: "Over", cls: "bg-terra-light text-terra" },
  off:  { label: "No signal", cls: "bg-elevated text-ink-faint" },
};

function goalStatus(v: number, target: number): NodeStatus {
  const pct = (v / target) * 100;
  if (pct < 60) return "low";
  if (pct <= 115) return "ok";
  return "high";
}
function limitStatus(v: number, limit: number): NodeStatus {
  const pct = (v / limit) * 100;
  if (pct <= 70) return "ok";
  if (pct <= 100) return "low"; // "approaching" — reuses the amber chip
  return "high";
}

export function BodyMap({ me }: { me: Me }) {
  const [period, setPeriod] = useState<Period>("day");
  const [totals, setTotals] = useState<Totals | null>(null);
  const [mealCount, setMealCount] = useState(0);
  const [caffeine, setCaffeine] = useState<{ day: number; week: number }>({ day: 0, week: 0 });
  const [brewCount, setBrewCount] = useState(0);
  const [panels, setPanels] = useState<LabPanel[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<NodeId>("gut");

  useEffect(() => {
    setLoading(true);
    fetch(`/api/users/${me.username}/nutrition?period=${period}`)
      .then((r) => r.json())
      .then((d) => { setTotals(d.totals); setMealCount(d.mealCount ?? 0); })
      .finally(() => setLoading(false));
  }, [period, me.username]);

  useEffect(() => {
    // Coffee logs carry caffeine — summed here for the brain node.
    fetch(`/api/users/${me.username}`)
      .then((r) => r.json())
      .then((d) => {
        const coffees: { caffeineMg: number | null; createdAt: string }[] = d.coffees ?? [];
        const now = Date.now();
        const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
        let day = 0, week = 0;
        for (const c of coffees) {
          const t = new Date(c.createdAt).getTime();
          const mg = c.caffeineMg ?? 0;
          if (t >= startOfDay.getTime()) day += mg;
          if (now - t < 7 * 86_400_000) week += mg;
        }
        setCaffeine({ day, week });
        setBrewCount(coffees.length);
      })
      .catch(() => {});
  }, [me.username]);

  useEffect(() => {
    fetch("/api/labs")
      .then((r) => r.json())
      .then((d) => setPanels(d.panels ?? []))
      .catch(() => {});
  }, []);

  const mult = period === "day" ? 1 : 7;
  const nodes = useMemo<NodeReading[]>(() => {
    const t = totals;
    const calGoal = (me.goals.calories ?? 2000) * mult;
    const protGoal = (me.goals.protein ?? 120) * mult;
    const fiberGoal = 30 * mult;
    const sodiumLimit = 2300 * mult;
    const caffeineLimit = 400 * (period === "day" ? 1 : 7);
    const caff = period === "day" ? caffeine.day : caffeine.week;

    const fiber = t?.fiber ?? 0;
    const protein = t?.protein ?? 0;
    const calories = t?.calories ?? 0;
    const sodium = t?.sodium ?? 0;

    // Latest panel drives the blood node; LDL is the headline marker when present.
    const latest = panels[0];
    const ldl = latest?.markers.find((m) => m.key === "ldl");
    const bloodHeadline = ldl ?? latest?.markers.find((m) => m.status !== "normal") ?? latest?.markers[0];
    const flaggedCount = latest?.markers.filter((m) => m.status !== "normal").length ?? 0;
    const bloodStatus: NodeStatus = !latest
      ? "off"
      : latest.markers.some((m) => m.status === "high" || m.status === "critical")
        ? "high"
        : latest.markers.some((m) => m.status === "low")
          ? "low"
          : "ok";

    return [
      {
        id: "brain", name: "Caffeine", system: "Brain · nervous system", icon: Brain,
        color: "--plum", value: Math.round(caff), unit: "mg", target: caffeineLimit, targetKind: "limit",
        status: limitStatus(caff, caffeineLimit),
        detail:
          caff === 0
            ? "No caffeine logged. When you log brews, this node tracks your load against the 400mg/day guideline — and, once your wearable connects, against your sleep."
            : caff <= caffeineLimit * 0.7
              ? `${Math.round(caff)}mg so far — comfortably inside the ${caffeineLimit}mg guideline. Sleep impact analysis unlocks when a wearable connects.`
              : `${Math.round(caff)}mg is pushing the ${caffeineLimit}mg guideline. Late doses fragment deep sleep — the forecaster will show the loop once sleep data streams in.`,
        cx: 100, cy: 28,
      },
      {
        id: "heart", name: "Sodium", system: "Heart · cardiovascular", icon: HeartPulse,
        color: "--terra", value: Math.round(sodium), unit: "mg", target: sodiumLimit, targetKind: "limit",
        status: t ? limitStatus(sodium, sodiumLimit) : "off",
        detail:
          sodium > sodiumLimit
            ? `${Math.round(sodium)}mg exceeds the ${sodiumLimit.toLocaleString()}mg guideline — sustained excess drives blood pressure. Your lipid panel, once uploaded, completes this node with LDL/HDL trends.`
            : `${Math.round(sodium).toLocaleString()}mg of ${sodiumLimit.toLocaleString()}mg guideline. Upload a lipid panel and this node starts tracking LDL, HDL and triglycerides against their optimal ranges.`,
        cx: 91, cy: 102,
      },
      {
        id: "muscle", name: "Protein", system: "Muscle · recovery", icon: Dumbbell,
        color: "--forest", value: Math.round(protein), unit: "g", target: Math.round(protGoal), targetKind: "goal",
        status: t ? goalStatus(protein, protGoal) : "off",
        detail:
          protein < protGoal * 0.6
            ? `${Math.round(protein)}g against a ${Math.round(protGoal)}g target — recovery runs on this. Front-load protein earlier in the day; the gap compounds by evening.`
            : `${Math.round(protein)}g of ${Math.round(protGoal)}g. Muscle protein synthesis is best served by spreading intake across meals — the logger tracks the split automatically.`,
        cx: 55, cy: 108,
      },
      {
        id: "core", name: "Energy", system: "Metabolism · intake", icon: Flame,
        color: "--amber", value: Math.round(calories), unit: "kcal", target: Math.round(calGoal), targetKind: "goal",
        status: t ? goalStatus(calories, calGoal) : "off",
        detail: `${Math.round(calories).toLocaleString()} of ${Math.round(calGoal).toLocaleString()} kcal. Once calorie-burn streams in from your watch, this becomes a true energy balance — intake against output, not intake against a constant.`,
        cx: 100, cy: 132,
      },
      {
        id: "gut", name: "Fiber", system: "Gut · digestion", icon: Wheat,
        color: "--pulse", value: Math.round(fiber), unit: "g", target: fiberGoal, targetKind: "goal",
        status: t ? goalStatus(fiber, fiberGoal) : "off",
        detail:
          fiber < fiberGoal * 0.6
            ? `${Math.round(fiber)}g against a ${fiberGoal}g target. Sustained low fiber is the pattern most correlated with LDL drift — legumes, whole grains and vegetables close it fastest.`
            : `${Math.round(fiber)}g of ${fiberGoal}g — the single intake most protective of your lipid panel. Keep this node green and the physician agent stays quiet.`,
        cx: 100, cy: 156,
      },
      latest
        ? {
            id: "blood" as const, name: bloodHeadline?.key === "ldl" ? "LDL" : "Bloodwork",
            system: "Blood · biomarkers", icon: Droplets,
            color: "--terra",
            value: bloodHeadline ? bloodHeadline.value : null,
            unit: bloodHeadline?.unit ?? "",
            target: bloodHeadline?.refHigh ?? 0,
            targetKind: "limit" as const,
            status: bloodStatus,
            detail:
              (latest.summary ??
                `${latest.markers.length} markers on file from your latest panel.`) +
              (flaggedCount > 0
                ? ` ${flaggedCount} marker${flaggedCount === 1 ? "" : "s"} sit outside range — open the panel for the full read.`
                : " Everything within range."),
            href: { to: "/body/labs", label: `View panels · last ${new Date(latest.takenAt).toLocaleDateString("en", { month: "short", day: "numeric" })}` },
            cx: 146, cy: 122,
          }
        : {
            id: "blood" as const, name: "Bloodwork", system: "Blood · biomarkers", icon: Droplets,
            color: "--terra", value: null, unit: "", target: 0, targetKind: "goal" as const,
            status: "off" as const,
            detail: "LDL, HDL, triglycerides, HbA1c, hemoglobin, vitamin D — every marker from your quarterly panel, tracked against its optimal range and your own history.",
            dormant: {
              reason: "Awaiting your first panel",
              cta: "Upload a lab PDF or a photo of the results page — the labs agent parses it in seconds and your history starts there.",
            },
            href: { to: "/body/labs", label: "Upload your first panel" },
            cx: 146, cy: 122,
          },
    ];
  }, [totals, caffeine, period, me.goals, mult, panels]);

  const sel = nodes.find((n) => n.id === selected)!;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Body</h1>
          <p className="readout-label mt-1">
            Live model · day {me.trackingDays} of tracking
          </p>
        </div>
        <div className="flex gap-1 rounded-full bg-surface border border-line p-0.5 shadow-soft">
          {(["day", "week"] as Period[]).map((p) => (
            <button key={p} onClick={() => setPeriod(p)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold transition",
                period === p ? "bg-ink text-bg" : "text-ink-muted hover:text-ink",
              )}>
              {p === "day" ? "Today" : "7 days"}
            </button>
          ))}
        </div>
      </div>

      {/* Body Score + correlation patterns — the prediction engine's face */}
      <BodyScoreCard />

      {/* Today's AI reading */}
      <DailyInsight />

      {/* The figure — constant graphite slab, per the console identity */}
      <div className="relative overflow-hidden rounded-3xl bg-[#0B0F12] shadow-pop ring-1 ring-white/10">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
            maskImage: "radial-gradient(ellipse 70% 60% at 50% 45%, #000 30%, transparent 100%)",
            WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 45%, #000 30%, transparent 100%)",
          }}
        />
        <div className="flex items-center justify-between px-5 pt-4">
          <span className="font-mono text-[10px] font-medium uppercase tracking-[0.22em] text-white/50">
            {loading ? "Syncing…" : period === "day" ? "Today's systems" : "Last 7 days"}
          </span>
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
        </div>

        <Figure nodes={nodes} selected={selected} onSelect={setSelected} />

        {/* Node chips */}
        <div className="no-scrollbar -mt-2 flex gap-2 overflow-x-auto px-4 pb-4">
          {nodes.map((n) => (
            <button
              key={n.id}
              onClick={() => setSelected(n.id)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-wider transition",
                selected === n.id
                  ? "bg-white/15 text-white ring-1 ring-white/30"
                  : "bg-white/[.05] text-white/50 hover:text-white/80",
              )}
            >
              <span
                className={cn("h-1.5 w-1.5 rounded-full", n.status === "off" && "opacity-30")}
                style={{ background: `rgb(var(${n.color}))` }}
              />
              {n.name}
              {n.value != null && (
                <span className="tnum normal-case text-white/80">{n.value.toLocaleString()}{n.unit}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Selected node detail */}
      <div className="card p-4">
        <div className="flex items-center gap-3">
          <div
            className="grid h-11 w-11 place-items-center rounded-2xl"
            style={{ background: `rgb(var(${sel.color}) / .14)`, color: `rgb(var(${sel.color}))` }}
          >
            <sel.icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="font-display font-semibold">{sel.name}</h2>
              <span className={cn("pill", STATUS_META[sel.status].cls)}>{STATUS_META[sel.status].label}</span>
            </div>
            <p className="readout-label mt-0.5">{sel.system}</p>
          </div>
          {sel.value != null && (
            <div className="text-right">
              <p className="tnum font-display text-2xl font-bold" style={{ color: `rgb(var(${sel.color}))` }}>
                {sel.value.toLocaleString()}
                <span className="ml-0.5 text-xs font-semibold text-ink-faint">{sel.unit}</span>
              </p>
              <p className="font-mono text-[10px] text-ink-faint">
                {sel.targetKind === "limit" ? "limit" : "target"} {sel.target.toLocaleString()}{sel.unit}
              </p>
            </div>
          )}
        </div>

        {sel.value != null && sel.target > 0 && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-elevated">
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{
                width: `${Math.min(100, (sel.value / sel.target) * 100)}%`,
                background: `rgb(var(${sel.color}))`,
              }}
            />
          </div>
        )}

        <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-bg p-3">
          <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-pulse-light">
            <Stethoscope className="h-3.5 w-3.5 text-pulse" />
          </span>
          <div className="min-w-0">
            <p className="readout-label text-pulse">Physician agent</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-muted">{sel.detail}</p>
          </div>
        </div>

        {sel.dormant && (
          <div className="mt-3 rounded-xl border border-dashed border-line p-3">
            <p className="text-xs font-semibold">{sel.dormant.reason}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{sel.dormant.cta}</p>
          </div>
        )}

        {sel.href && (
          <Link href={sel.href.to} className="btn-pulse mt-3 w-full py-2.5 text-sm">
            {sel.href.label}
          </Link>
        )}
      </div>

      {/* Data streams feeding the model */}
      <div className="card overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-semibold text-sm">Data streams</h2>
          <p className="text-xs text-ink-muted mt-0.5">What&apos;s feeding your model right now</p>
        </div>
        <StreamRow
          icon={Utensils} tone="text-pulse" bg="bg-pulse-light" live
          name="Meals" agent="Logger agent"
          note={mealCount > 0 ? `${mealCount} logged ${period === "day" ? "today" : "this week"}` : "No logs yet this period"}
          href="/log"
        />
        <StreamRow
          icon={Coffee} tone="text-amber" bg="bg-amber-light" live
          name="Coffee" agent="Logger agent"
          note={brewCount > 0 ? `${brewCount} brews on record` : "No brews on record"}
          href="/log/coffee"
        />
        <StreamRow
          icon={Watch} tone="text-plum" bg="bg-plum-light"
          name="Wearable" agent="Forecaster agent"
          note="Sleep, burn and heart rate — connects via the mobile app"
        />
        <StreamRow
          icon={Droplets} tone="text-terra" bg="bg-terra-light" live={panels.length > 0}
          name="Bloodwork" agent="Physician agent"
          note={
            panels.length > 0
              ? `${panels.length} panel${panels.length === 1 ? "" : "s"} on file · last ${new Date(panels[0].takenAt).toLocaleDateString("en", { month: "short", day: "numeric" })}`
              : "Upload your quarterly panel — parsed in seconds"
          }
          href="/body/labs"
        />
      </div>

      {loading && (
        <div className="flex justify-center py-2">
          <Loader2 className="h-5 w-5 animate-spin text-ink-faint" />
        </div>
      )}
    </div>
  );
}

function StreamRow({
  icon: Icon, tone, bg, name, agent, note, live, href,
}: {
  icon: typeof Activity; tone: string; bg: string; name: string;
  agent: string; note: string; live?: boolean; href?: string;
}) {
  const inner = (
    <>
      <div className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", bg)}>
        <Icon className={cn("h-4 w-4", tone)} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">{name}</span>
          {live ? (
            <span className="flex items-center gap-1 font-mono text-[9px] font-medium uppercase tracking-widest text-forest">
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-forest" /> Live
            </span>
          ) : (
            <span className="font-mono text-[9px] font-medium uppercase tracking-widest text-ink-faint">Dormant</span>
          )}
        </div>
        <p className="truncate text-xs text-ink-muted">{note}</p>
      </div>
      <span className="readout-label shrink-0">{agent}</span>
    </>
  );
  const cls = "flex items-center gap-3 border-b border-line px-4 py-3 last:border-0";
  if (href) return <Link href={href} className={cn(cls, "transition hover:bg-elevated/50")}>{inner}</Link>;
  return <div className={cls}>{inner}</div>;
}

/* ───────────────────── the holographic figure ───────────────────── */

function Figure({
  nodes, selected, onSelect,
}: {
  nodes: NodeReading[];
  selected: NodeId;
  onSelect: (id: NodeId) => void;
}) {
  return (
    <svg viewBox="0 0 200 300" className="mx-auto block h-[340px] w-auto max-w-full px-6 py-2" role="group" aria-label="Body systems map">
      <defs>
        <linearGradient id="bm-skin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.10" />
          <stop offset="55%" stopColor="#22D3EE" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#34D399" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id="bm-stroke" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.5" />
        </linearGradient>
        <filter id="bm-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <clipPath id="bm-clip">
          <BodySilhouette asClip />
        </clipPath>
      </defs>

      {/* Figure fill + scan lines + outline */}
      <g>
        <BodySilhouette fill="url(#bm-skin)" />
        <g clipPath="url(#bm-clip)">
          {Array.from({ length: 30 }).map((_, i) => (
            <line key={i} x1="0" x2="200" y1={i * 10 + 4} y2={i * 10 + 4} stroke="#34D399" strokeOpacity="0.07" strokeWidth="1" />
          ))}
        </g>
        <BodySilhouette fill="none" stroke="url(#bm-stroke)" strokeWidth={1.4} filter="url(#bm-glow)" />
      </g>

      {/* Nodes */}
      {nodes.map((n) => {
        const active = n.id === selected;
        const c = `rgb(var(${n.color}))`;
        const dead = n.status === "off" && n.value == null;
        return (
          <g key={n.id} onClick={() => onSelect(n.id)} className="cursor-pointer" role="button" aria-label={n.name}>
            {/* generous invisible tap target */}
            <circle cx={n.cx} cy={n.cy} r="16" fill="transparent" />
            {active && (
              <circle cx={n.cx} cy={n.cy} r="11" fill="none" stroke={c} strokeOpacity="0.5" strokeWidth="1">
                <animate attributeName="r" values="9;13;9" dur="2.4s" repeatCount="indefinite" />
                <animate attributeName="stroke-opacity" values="0.55;0.1;0.55" dur="2.4s" repeatCount="indefinite" />
              </circle>
            )}
            <circle cx={n.cx} cy={n.cy} r={active ? 6 : 4.5} fill={c} fillOpacity={dead ? 0.25 : 0.9} filter="url(#bm-glow)" />
            <circle cx={n.cx} cy={n.cy} r="1.8" fill="#0B0F12" />
          </g>
        );
      })}
    </svg>
  );
}

/*
 * Stylized front-facing figure, symmetric about x=100 in a 200×300 box.
 * Deliberately abstract — a hologram, not an anatomy chart.
 */
function BodySilhouette(props: React.SVGProps<SVGPathElement> & { asClip?: boolean }) {
  const { asClip, ...rest } = props;
  const d = [
    // head
    "M 100 12",
    "C 91 12, 85 19, 85 28",
    "C 85 37, 91 44, 100 44",
    "C 109 44, 115 37, 115 28",
    "C 115 19, 109 12, 100 12",
    "Z",
    // body
    "M 92 50",
    "C 92 56, 88 59, 79 62",       // left neck → shoulder
    "C 66 66, 59 72, 57 82",       // shoulder cap
    "L 48 132",                    // outer left arm
    "C 46 140, 47 146, 50 148",    // hand
    "C 54 150, 58 147, 59 140",    // hand inner
    "L 68 96",                     // inner arm to armpit
    "C 70 112, 68 124, 70 138",    // torso left
    "C 71 148, 68 154, 68 162",    // waist → hip
    "C 68 184, 73 204, 76 226",    // outer thigh
    "L 80 268",                    // outer shin
    "C 80 276, 78 282, 82 285",    // ankle/foot
    "L 94 285",
    "C 94 276, 93 262, 93 250",    // inner shin
    "L 97 190",                    // inner thigh
    "L 100 172",                   // crotch
    "L 103 190",
    "L 107 250",
    "C 107 262, 106 276, 106 285",
    "L 118 285",
    "C 122 282, 120 276, 120 268",
    "L 124 226",
    "C 127 204, 132 184, 132 162",
    "C 132 154, 129 148, 130 138",
    "C 132 124, 130 112, 132 96",  // torso right → armpit
    "L 141 140",
    "C 142 147, 146 150, 150 148",
    "C 153 146, 154 140, 152 132",
    "L 143 82",
    "C 141 72, 134 66, 121 62",
    "C 112 59, 108 56, 108 50",
    "C 105 52, 95 52, 92 50",
    "Z",
  ].join(" ");
  return <path d={d} {...rest} />;
}
