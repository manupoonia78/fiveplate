"use client";

import { useEffect, useRef, useState } from "react";
import { Download, X, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

// Strava-style share overlay. Renders 1080x1920 SVG templates with no
// background fill — users drop them onto their own Instagram-story photo.
// Each template is a pure function of `Stats`, so previews and the final
// download are pixel-identical.

export type ShareStats = {
  period: "day" | "week" | "month";
  totals: { calories: number; protein: number; carbs: number; fat: number; fiber: number; sugar: number; sodium: number };
  avgPerDay: { calories: number; protein: number; carbs: number; fat: number } | null;
  activeDays: number;
  daysInPeriod: number;
  mealCount: number;
  days: { date: string; calories: number; protein: number; carbs: number; fat: number; meals: number }[];
};

const TEMPLATE_IDS = ["bold", "ring", "minimal", "receipt"] as const;
type TemplateId = (typeof TEMPLATE_IDS)[number];

const TEMPLATE_LABEL: Record<TemplateId, string> = {
  bold: "Bold",
  ring: "Ring",
  minimal: "Minimal",
  receipt: "Receipt",
};

export function ShareOverlayModal({
  open,
  onClose,
  stats,
  username,
}: {
  open: boolean;
  onClose: () => void;
  stats: ShareStats | null;
  username?: string;
}) {
  const [selected, setSelected] = useState<TemplateId>("bold");
  const [downloading, setDownloading] = useState(false);
  const liveWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open || !stats) return null;

  async function handleDownload() {
    const svg = liveWrapRef.current?.querySelector("svg");
    if (!svg) return;
    setDownloading(true);
    try {
      const blob = await svgToPngBlob(svg as SVGSVGElement, 1080, 1920);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `fiveplate-${stats!.period}-${selected}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("[share] download failed", e);
      alert("Couldn't generate the image. Try a different template.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 text-white">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-white/60 font-semibold">Share</div>
          <div className="text-base font-semibold">
            {stats.period === "day" ? "Today" : stats.period === "week" ? "This week" : "This month"}
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="w-9 h-9 grid place-items-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <X className="w-5 h-5"/>
        </button>
      </div>

      {/* Live preview (the one that gets downloaded) */}
      <div className="flex-1 min-h-0 flex items-center justify-center px-4">
        <div
          ref={liveWrapRef}
          className="rounded-2xl shadow-2xl overflow-hidden"
          style={{
            // Checker pattern hints at transparency — same trick Figma uses.
            backgroundImage:
              "linear-gradient(45deg,#2a2a28 25%,transparent 25%),linear-gradient(-45deg,#2a2a28 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#2a2a28 75%),linear-gradient(-45deg,transparent 75%,#2a2a28 75%)",
            backgroundSize: "24px 24px",
            backgroundPosition: "0 0,0 12px,12px -12px,-12px 0",
            backgroundColor: "#1c1c1a",
          }}
        >
          <Template
            id={selected}
            stats={stats}
            username={username}
            // Aspect-fit into available viewport; CSS handles scaling.
            style={{ width: "min(58vh,360px)", height: "auto", display: "block" }}
          />
        </div>
      </div>

      {/* Template carousel */}
      <div className="px-4 pb-3 pt-2">
        <div className="flex gap-3 overflow-x-auto scrollbar-none -mx-4 px-4">
          {TEMPLATE_IDS.map((id) => (
            <button
              key={id}
              onClick={() => setSelected(id)}
              className={cn(
                "shrink-0 rounded-xl overflow-hidden border-2 transition",
                selected === id ? "border-pulse" : "border-white/15 hover:border-white/40"
              )}
              aria-label={`Use ${TEMPLATE_LABEL[id]} template`}
            >
              <div
                className="relative"
                style={{
                  backgroundImage:
                    "linear-gradient(45deg,#2a2a28 25%,transparent 25%),linear-gradient(-45deg,#2a2a28 25%,transparent 25%)",
                  backgroundSize: "12px 12px",
                  backgroundPosition: "0 0,0 6px",
                  backgroundColor: "#1c1c1a",
                }}
              >
                <Template
                  id={id}
                  stats={stats}
                  username={username}
                  style={{ width: 88, height: 156, display: "block" }}
                />
              </div>
              <div className={cn(
                "text-[10px] font-semibold uppercase tracking-wider py-1 text-center",
                selected === id ? "bg-pulse text-white" : "bg-white/10 text-white/80"
              )}>
                {TEMPLATE_LABEL[id]}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Download */}
      <div className="px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-1">
        <button
          onClick={handleDownload}
          disabled={downloading}
          className="w-full h-12 rounded-full bg-pulse text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {downloading ? <Loader2 className="w-5 h-5 animate-spin"/> : <Download className="w-5 h-5"/>}
          {downloading ? "Saving…" : "Download PNG"}
        </button>
        <div className="text-center text-[11px] text-white/50 mt-2">
          Transparent overlay — open Instagram, add it as a sticker on top of your story.
        </div>
      </div>
    </div>
  );
}

// ---------- Template registry ---------- //

type TemplateProps = { stats: ShareStats; username?: string; style?: React.CSSProperties };

function Template({ id, ...props }: { id: TemplateId } & TemplateProps) {
  switch (id) {
    case "bold": return <BoldTemplate {...props}/>;
    case "ring": return <RingTemplate {...props}/>;
    case "minimal": return <MinimalTemplate {...props}/>;
    case "receipt": return <ReceiptTemplate {...props}/>;
  }
}

// ---------- Shared bits ---------- //

const FONT_DISPLAY = "Georgia, 'Times New Roman', ui-serif, serif";
const FONT_SANS = "'Helvetica Neue', Helvetica, Arial, ui-sans-serif, system-ui, sans-serif";
const FONT_MONO = "'Courier New', ui-monospace, monospace";

// Macro palette — same hues across all templates so they read as a set.
const C_PROTEIN = "#33B894";
const C_CARBS   = "#E89B3A";
const C_FAT     = "#E66B47";
const C_KCAL    = "#FFFFFF";

function periodLabel(p: ShareStats["period"]) {
  return p === "day" ? "TODAY" : p === "week" ? "THIS WEEK" : "THIS MONTH";
}

function fmtKcal(n: number) {
  return Math.round(n).toLocaleString();
}

// One drop-shadow filter per SVG so white text stays readable on light photos.
function ShadowDefs({ id }: { id: string }) {
  return (
    <defs>
      <filter id={id} x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="8" floodColor="#000" floodOpacity="0.55"/>
      </filter>
    </defs>
  );
}

function BrandPill({ cx, cy, dark = true }: { cx: number; cy: number; dark?: boolean }) {
  const fg = dark ? "#FFFFFF" : "#1C1C1A";
  const bg = dark ? "rgba(28,28,26,0.85)" : "rgba(255,255,255,0.92)";
  const text = "five plate · fiveplate.com";
  const w = 480, h = 60;
  return (
    <g>
      <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={h / 2} fill={bg}/>
      <text
        x={cx} y={cy + 8} textAnchor="middle"
        fontFamily={FONT_SANS} fontSize={22} fontWeight={700} letterSpacing={3} fill={fg}
      >
        {text.toUpperCase()}
      </text>
    </g>
  );
}

// ---------- Bold — 4 dark stat chips, no full-card background ---------- //

const BoldTemplate = ({ stats, username, style }: TemplateProps) => {
  const t = stats.totals;
  // 2x2 grid of equal-weight stat chips. Calories is one of four — not the lead.
  const chip = (col: number, row: number, label: string, value: string, accent: string) => {
    const W = 420, H = 320, gap = 40;
    const totalW = W * 2 + gap;
    const x = (1080 - totalW) / 2 + col * (W + gap);
    const y = 560 + row * (H + gap);
    return (
      <g key={`${col}-${row}`}>
        <rect x={x} y={y} width={W} height={H} rx={36} fill="rgba(28,28,26,0.88)"/>
        <text
          x={x + 36} y={y + 64}
          fontFamily={FONT_SANS} fontSize={22} fontWeight={700} letterSpacing={4}
          fill={accent}
        >
          {label}
        </text>
        <text
          x={x + 36} y={y + 240}
          fontFamily={FONT_DISPLAY} fontSize={140} fontWeight={700}
          fill="#FFFFFF"
        >
          {value}
        </text>
      </g>
    );
  };

  return (
    <SvgRoot style={style}>
      <ShadowDefs id="bold-ds"/>

      {/* Period badge */}
      <g filter="url(#bold-ds)">
        <rect x={(1080 - 360) / 2} y={400} width={360} height={64} rx={32} fill="rgba(28,28,26,0.88)"/>
        <text x={540} y={444} textAnchor="middle"
          fontFamily={FONT_SANS} fontSize={24} fontWeight={700} letterSpacing={5} fill="#FFFFFF">
          {periodLabel(stats.period)}
        </text>
      </g>

      {/* 2x2 stat grid */}
      {chip(0, 0, "KCAL",    fmtKcal(t.calories),       C_KCAL)}
      {chip(1, 0, "PROTEIN", `${Math.round(t.protein)}g`, C_PROTEIN)}
      {chip(0, 1, "CARBS",   `${Math.round(t.carbs)}g`,   C_CARBS)}
      {chip(1, 1, "FAT",     `${Math.round(t.fat)}g`,     C_FAT)}

      {/* Username + brand */}
      {username && (
        <text x={540} y={1340} textAnchor="middle" filter="url(#bold-ds)"
          fontFamily={FONT_SANS} fontSize={28} fontWeight={600} letterSpacing={2} fill="#FFFFFF">
          @{username}
        </text>
      )}
      <BrandPill cx={540} cy={1420} dark={true}/>
    </SvgRoot>
  );
};

// ---------- Ring — donut (transparent), stats below ---------- //

const RingTemplate = ({ stats, username, style }: TemplateProps) => {
  const t = stats.totals;
  const pCal = t.protein * 4, cCal = t.carbs * 4, fCal = t.fat * 9;
  const total = pCal + cCal + fCal || 1;
  const r = 280, cx = 540, cy = 760;
  const C = 2 * Math.PI * r;
  const segP = (pCal / total) * C;
  const segC = (cCal / total) * C;
  const segF = (fCal / total) * C;

  const ring = (color: string, len: number, offset: number) => (
    <circle
      cx={cx} cy={cy} r={r}
      fill="none" stroke={color} strokeWidth={56}
      strokeDasharray={`${len} ${C - len}`}
      strokeDashoffset={-offset}
      transform={`rotate(-90 ${cx} ${cy})`}
    />
  );

  // Stat pills below the ring — equal-weight kcal/P/C/F.
  const pill = (i: number, label: string, value: string, color: string) => {
    const W = 220, H = 130, gap = 16;
    const totalW = W * 4 + gap * 3;
    const x = (1080 - totalW) / 2 + i * (W + gap);
    const y = 1140;
    return (
      <g key={label}>
        <rect x={x} y={y} width={W} height={H} rx={26} fill="rgba(28,28,26,0.88)"/>
        <text x={x + W / 2} y={y + 42} textAnchor="middle"
          fontFamily={FONT_SANS} fontSize={18} fontWeight={700} letterSpacing={3} fill={color}>
          {label}
        </text>
        <text x={x + W / 2} y={y + 102} textAnchor="middle"
          fontFamily={FONT_DISPLAY} fontSize={56} fontWeight={700} fill="#FFFFFF">
          {value}
        </text>
      </g>
    );
  };

  return (
    <SvgRoot style={style}>
      <ShadowDefs id="ring-ds"/>

      {/* Period badge */}
      <g filter="url(#ring-ds)">
        <rect x={(1080 - 360) / 2} y={400} width={360} height={64} rx={32} fill="rgba(28,28,26,0.88)"/>
        <text x={540} y={444} textAnchor="middle"
          fontFamily={FONT_SANS} fontSize={24} fontWeight={700} letterSpacing={5} fill="#FFFFFF">
          {periodLabel(stats.period)}
        </text>
      </g>

      {/* Donut */}
      <g filter="url(#ring-ds)">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={56}/>
        {ring(C_PROTEIN, segP, 0)}
        {ring(C_CARBS,   segC, segP)}
        {ring(C_FAT,     segF, segP + segC)}
      </g>

      {/* Center: meals (NOT calories). Keeps macro split as the visual headline. */}
      <text x={cx} y={cy - 4} textAnchor="middle" filter="url(#ring-ds)"
        fontFamily={FONT_DISPLAY} fontSize={150} fontWeight={700} fill="#FFFFFF">
        {stats.mealCount}
      </text>
      <text x={cx} y={cy + 60} textAnchor="middle" filter="url(#ring-ds)"
        fontFamily={FONT_SANS} fontSize={24} fontWeight={700} letterSpacing={5} fill="rgba(255,255,255,0.85)">
        {stats.mealCount === 1 ? "MEAL" : "MEALS"}
      </text>

      {/* Stat pills */}
      {pill(0, "KCAL",    fmtKcal(t.calories),       C_KCAL)}
      {pill(1, "PROTEIN", `${Math.round(t.protein)}g`, C_PROTEIN)}
      {pill(2, "CARBS",   `${Math.round(t.carbs)}g`,   C_CARBS)}
      {pill(3, "FAT",     `${Math.round(t.fat)}g`,     C_FAT)}

      {username && (
        <text x={540} y={1340} textAnchor="middle" filter="url(#ring-ds)"
          fontFamily={FONT_SANS} fontSize={26} fontWeight={600} letterSpacing={2} fill="#FFFFFF">
          @{username}
        </text>
      )}
      <BrandPill cx={540} cy={1420} dark={true}/>
    </SvgRoot>
  );
};

// ---------- Minimal — pure typography, no card ---------- //

const MinimalTemplate = ({ stats, username, style }: TemplateProps) => {
  const t = stats.totals;
  // Four equal stat lines arranged in two rows of two — calories one of four.
  const cell = (col: number, row: number, label: string, value: string) => {
    const W = 420, H = 200, gap = 40;
    const totalW = W * 2 + gap;
    const x = (1080 - totalW) / 2 + col * (W + gap);
    const y = 700 + row * (H + 30);
    return (
      <g key={label} filter="url(#min-ds)">
        <text x={x + W / 2} y={y + 30} textAnchor="middle"
          fontFamily={FONT_SANS} fontSize={20} fontWeight={700} letterSpacing={5} fill="#FFFFFF" opacity={0.85}>
          {label}
        </text>
        <text x={x + W / 2} y={y + 140} textAnchor="middle"
          fontFamily={FONT_DISPLAY} fontStyle="italic" fontSize={110} fontWeight={400} fill="#FFFFFF">
          {value}
        </text>
        <line x1={x + W / 2 - 36} x2={x + W / 2 + 36} y1={y + 170} y2={y + 170} stroke="#FFFFFF" strokeWidth={1.5} opacity={0.7}/>
      </g>
    );
  };

  return (
    <SvgRoot style={style}>
      <ShadowDefs id="min-ds"/>

      {/* Tiny period header */}
      <g filter="url(#min-ds)">
        <text x={540} y={520} textAnchor="middle"
          fontFamily={FONT_SANS} fontSize={22} fontWeight={700} letterSpacing={6} fill="#FFFFFF">
          {periodLabel(stats.period)}
        </text>
        <text x={540} y={620} textAnchor="middle"
          fontFamily={FONT_DISPLAY} fontStyle="italic" fontSize={64} fontWeight={400} fill="#FFFFFF">
          on the plate
        </text>
      </g>

      {cell(0, 0, "KCAL",    fmtKcal(t.calories))}
      {cell(1, 0, "PROTEIN", `${Math.round(t.protein)}g`)}
      {cell(0, 1, "CARBS",   `${Math.round(t.carbs)}g`)}
      {cell(1, 1, "FAT",     `${Math.round(t.fat)}g`)}

      {username && (
        <text x={540} y={1300} textAnchor="middle" filter="url(#min-ds)"
          fontFamily={FONT_DISPLAY} fontStyle="italic" fontSize={32} fill="#FFFFFF">
          @{username}
        </text>
      )}
      <BrandPill cx={540} cy={1380} dark={true}/>
    </SvgRoot>
  );
};

// ---------- Receipt — small centered sticker ---------- //

const ReceiptTemplate = ({ stats, username, style }: TemplateProps) => {
  const t = stats.totals;
  const items: { l: string; r: string }[] = [
    { l: "kcal",    r: fmtKcal(t.calories) },
    { l: "protein", r: `${Math.round(t.protein)} g` },
    { l: "carbs",   r: `${Math.round(t.carbs)} g` },
    { l: "fat",     r: `${Math.round(t.fat)} g` },
    { l: "fiber",   r: `${Math.round(t.fiber)} g` },
    { l: "meals",   r: String(stats.mealCount) },
  ];
  if (stats.avgPerDay && stats.period !== "day") {
    items.push({ l: "avg/day", r: `${fmtKcal(stats.avgPerDay.calories)} kcal` });
  }

  const w = 720, x0 = (1080 - w) / 2;
  const headerH = 230;
  const rowH = 64;
  const footerH = 140;
  const totalH = headerH + rowH * items.length + footerH;
  const top = (1920 - totalH) / 2;
  const padX = 60;

  return (
    <SvgRoot style={style}>
      <ShadowDefs id="rcpt-ds"/>
      <g filter="url(#rcpt-ds)">
        {/* Body */}
        <rect x={x0} y={top + 18} width={w} height={totalH - 36} fill="#FFFEF7"/>
        <ReceiptEdge x={x0} y={top + 18} w={w} flip={false}/>
        <ReceiptEdge x={x0} y={top + totalH - 18} w={w} flip={true}/>

        {/* Header */}
        <text x={1080 / 2} y={top + 90} textAnchor="middle"
          fontFamily={FONT_MONO} fontSize={32} fontWeight={700} letterSpacing={5} fill="#1C1C1A">
          FIVE PLATE
        </text>
        <text x={1080 / 2} y={top + 130} textAnchor="middle"
          fontFamily={FONT_MONO} fontSize={20} letterSpacing={3} fill="#5C5A52">
          {periodLabel(stats.period)}
        </text>
        <line x1={x0 + padX} x2={x0 + w - padX} y1={top + 162} y2={top + 162} stroke="#1C1C1A" strokeDasharray="4 6"/>

        {/* Rows */}
        {items.map((it, i) => {
          const y = top + headerH + i * rowH;
          return (
            <g key={it.l}>
              <text x={x0 + padX} y={y} fontFamily={FONT_MONO} fontSize={26} fill="#1C1C1A">
                {it.l}
              </text>
              <text x={x0 + w - padX} y={y} textAnchor="end" fontFamily={FONT_MONO} fontSize={26} fontWeight={700} fill="#1C1C1A">
                {it.r}
              </text>
            </g>
          );
        })}

        {/* Footer */}
        <line
          x1={x0 + padX} x2={x0 + w - padX}
          y1={top + headerH + items.length * rowH + 18}
          y2={top + headerH + items.length * rowH + 18}
          stroke="#1C1C1A" strokeDasharray="4 6"
        />
        <text x={1080 / 2} y={top + headerH + items.length * rowH + 64} textAnchor="middle"
          fontFamily={FONT_MONO} fontSize={20} letterSpacing={2} fill="#1C1C1A">
          {username ? `@${username}` : "thank you for eating"}
        </text>
        <text x={1080 / 2} y={top + headerH + items.length * rowH + 100} textAnchor="middle"
          fontFamily={FONT_MONO} fontSize={18} letterSpacing={3} fill="#5C5A52">
          fiveplate.com
        </text>
      </g>
    </SvgRoot>
  );
};

function ReceiptEdge({ x, y, w, flip }: { x: number; y: number; w: number; flip: boolean }) {
  const teeth = 22;
  const tw = w / teeth;
  const h = 18;
  const dir = flip ? 1 : -1;
  let d = `M ${x} ${y}`;
  for (let i = 0; i < teeth; i++) {
    const cx = x + i * tw + tw / 2;
    d += ` L ${cx} ${y + dir * h} L ${x + (i + 1) * tw} ${y}`;
  }
  return <path d={d} fill="#FFFEF7"/>;
}

// ---------- Helpers ---------- //

function SvgRoot({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1080 1920"
      width={1080}
      height={1920}
      style={style}
    >
      {children}
    </svg>
  );
}

// ---------- SVG → PNG ---------- //

async function svgToPngBlob(svg: SVGSVGElement, w: number, h: number): Promise<Blob> {
  // Clone so we can stamp xmlns attributes without polluting the DOM tree.
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
  clone.setAttribute("width", String(w));
  clone.setAttribute("height", String(h));
  const xml = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await loadImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    ctx.clearRect(0, 0, w, h); // keep transparency
    ctx.drawImage(img, 0, 0, w, h);
    const png: Blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob null"))), "image/png");
    });
    return png;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

export default ShareOverlayModal;
