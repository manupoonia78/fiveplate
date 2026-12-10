"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown, Droplets, FileText, Loader2, Stethoscope, Trash2, Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BackButton } from "@/components/BackButton";

type Marker = {
  id: string; key: string; label: string; value: number; unit: string;
  refLow: number | null; refHigh: number | null; status: string; note: string | null;
};
type Panel = {
  id: string; takenAt: string; uploadedAt: string;
  labName: string | null; fileName: string | null; summary: string | null;
  markers: Marker[];
};

const STATUS_STYLE: Record<string, string> = {
  normal: "bg-forest-light text-forest",
  low: "bg-amber-light text-amber",
  high: "bg-terra-light text-terra",
  critical: "bg-terra text-white",
};

const ERRORS: Record<string, string> = {
  not_a_lab_report: "That doesn't look like a lab report — try the PDF or a clear photo of the results page.",
  no_markers_found: "Couldn't read any markers from that file. A sharper photo or the original PDF works best.",
  unsupported_file: "Use a PDF, JPEG, PNG or WebP.",
  file_too_large: "That file is over 15MB — export a smaller PDF or photograph the results page.",
  parse_failed: "The labs parser hit a snag. Try again in a moment.",
};

export default function LabsPage() {
  const router = useRouter();
  const [panels, setPanels] = useState<Panel[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openPanel, setOpenPanel] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/labs");
    if (r.ok) {
      const d = await r.json();
      setPanels(d.panels);
      if (d.panels.length > 0) setOpenPanel(d.panels[0].id);
    } else {
      setPanels([]);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function onFile(file: File) {
    setError(null);
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result as string);
        fr.onerror = rej;
        fr.readAsDataURL(file);
      });
      const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
      const r = await fetch("/api/labs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileBase64: base64,
          mimeType: file.type || "application/pdf",
          fileName: file.name,
        }),
      });
      const d = await r.json();
      if (!r.ok) {
        setError(ERRORS[d.error] ?? "Something went wrong. Try again.");
        return;
      }
      await load();
      setOpenPanel(d.panel.id);
      router.refresh();
    } catch {
      setError("Couldn't read that file. Try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this panel and all its markers?")) return;
    await fetch(`/api/labs/${id}`, { method: "DELETE" });
    await load();
  }

  // marker key → [{takenAt, value}] across panels, oldest→newest, for trends.
  const history = useMemo(() => {
    const map = new Map<string, { t: string; v: number }[]>();
    for (const p of [...(panels ?? [])].sort((a, b) => a.takenAt.localeCompare(b.takenAt))) {
      for (const m of p.markers) {
        if (m.key === "other") continue;
        if (!map.has(m.key)) map.set(m.key, []);
        map.get(m.key)!.push({ t: p.takenAt, v: m.value });
      }
    }
    return map;
  }, [panels]);

  return (
    <div className="space-y-4">
      <BackButton fallback="/body" />

      <div>
        <h1 className="font-display text-2xl font-bold">Bloodwork</h1>
        <p className="readout-label mt-1">Quarterly panels · parsed by the labs agent</p>
      </div>

      {/* Upload */}
      <div className="card p-4">
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className={cn(
            "w-full rounded-xl border-2 border-dashed border-line bg-bg px-4 py-8 text-center transition",
            !uploading && "hover:border-pulse/50 hover:bg-pulse-light/20",
          )}
        >
          {uploading ? (
            <div className="flex flex-col items-center gap-3">
              <div className="relative">
                <Loader2 className="h-8 w-8 animate-spin text-pulse" />
              </div>
              <div>
                <p className="text-sm font-semibold">Physician agent is reading your panel…</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Extracting markers, ranges and dates — usually 10–20 seconds.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-terra-light">
                <Droplets className="h-6 w-6 text-terra" />
              </div>
              <div>
                <p className="text-sm font-semibold">Upload a blood report</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Lab PDF or a clear photo of the results page · lipids, HbA1c, CBC, vitamins — anything
                </p>
              </div>
              <span className="btn-ghost pointer-events-none px-4 py-2 text-xs">
                <Upload className="h-3.5 w-3.5" /> Choose file
              </span>
            </div>
          )}
        </button>
        {error && (
          <div role="alert" className="mt-3 rounded-xl border border-terra/25 bg-terra-light px-3.5 py-2.5 text-sm text-terra">
            {error}
          </div>
        )}
        <p className="mt-3 text-center text-[11px] leading-relaxed text-ink-faint">
          Panels are private to you — they never appear in any feed. fiveplate explains
          reference ranges; it doesn&apos;t diagnose. Bring surprises to your doctor.
        </p>
      </div>

      {/* Panels */}
      {panels === null ? (
        <div className="py-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-ink-faint" /></div>
      ) : panels.length === 0 ? (
        <div className="card p-6 text-center">
          <FileText className="mx-auto mb-2 h-7 w-7 text-ink-faint" />
          <p className="text-sm font-semibold">No panels yet</p>
          <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-ink-muted">
            Your biomarker history starts with the first upload. Each panel after that
            turns numbers into trends — and trends are what the forecaster runs on.
          </p>
        </div>
      ) : (
        panels.map((p) => (
          <PanelCard
            key={p.id}
            panel={p}
            open={openPanel === p.id}
            onToggle={() => setOpenPanel(openPanel === p.id ? null : p.id)}
            onDelete={() => remove(p.id)}
            history={history}
          />
        ))
      )}
    </div>
  );
}

function PanelCard({
  panel, open, onToggle, onDelete, history,
}: {
  panel: Panel; open: boolean; onToggle: () => void; onDelete: () => void;
  history: Map<string, { t: string; v: number }[]>;
}) {
  const d = new Date(panel.takenAt);
  const flagged = panel.markers.filter((m) => m.status !== "normal").length;
  return (
    <div className="card overflow-hidden">
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-terra-light">
          <Droplets className="h-5 w-5 text-terra" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {d.toLocaleDateString("en", { month: "long", day: "numeric", year: "numeric" })}
          </p>
          <p className="truncate text-xs text-ink-muted">
            {panel.labName ?? panel.fileName ?? "Panel"} · {panel.markers.length} markers
            {flagged > 0 && <span className="text-terra"> · {flagged} flagged</span>}
          </p>
        </div>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-ink-faint transition", open && "rotate-180")} />
      </button>

      {open && (
        <div className="border-t border-line">
          {panel.summary && (
            <div className="flex items-start gap-2.5 border-b border-line bg-bg/60 px-4 py-3">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-pulse-light">
                <Stethoscope className="h-3.5 w-3.5 text-pulse" />
              </span>
              <div>
                <p className="readout-label text-pulse">Physician agent</p>
                <p className="mt-1 text-sm leading-relaxed text-ink-muted">{panel.summary}</p>
              </div>
            </div>
          )}

          {panel.markers.map((m) => (
            <MarkerRow key={m.id} m={m} trend={history.get(m.key)} />
          ))}

          <div className="flex justify-end px-4 py-2.5">
            <button onClick={onDelete}
              className="flex items-center gap-1.5 text-xs font-semibold text-ink-faint transition hover:text-terra">
              <Trash2 className="h-3.5 w-3.5" /> Delete panel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MarkerRow({ m, trend }: { m: Marker; trend?: { t: string; v: number }[] }) {
  const hasRange = m.refLow != null || m.refHigh != null;
  // Position of the value inside [refLow, refHigh], padded 15% each side so
  // out-of-range values still render inside the track.
  let pos = 0.5;
  if (hasRange) {
    const lo = m.refLow ?? Math.min(m.value, (m.refHigh ?? m.value) * 0.4);
    const hi = m.refHigh ?? Math.max(m.value, (m.refLow ?? m.value) * 1.8);
    pos = hi > lo ? Math.max(0.02, Math.min(0.98, 0.15 + 0.7 * ((m.value - lo) / (hi - lo)))) : 0.5;
  }
  const showTrend = trend && trend.length >= 2;

  return (
    <div className="border-b border-line px-4 py-3 last:border-0">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold">{m.label}</span>
            <span className={cn("pill", STATUS_STYLE[m.status] ?? "bg-elevated text-ink-muted")}>{m.status}</span>
          </div>
          {hasRange && (
            <p className="font-mono text-[10px] text-ink-faint">
              ref {m.refLow ?? "–"}–{m.refHigh ?? "–"} {m.unit}
            </p>
          )}
        </div>
        {showTrend && <Sparkline points={trend!} status={m.status} />}
        <div className="tnum text-right font-display text-xl font-bold">
          {m.value}
          <span className="ml-1 text-[10px] font-semibold text-ink-faint">{m.unit}</span>
        </div>
      </div>

      {hasRange && (
        <div className="relative mt-2 h-1.5 rounded-full bg-elevated">
          {/* in-range band */}
          <div className="absolute inset-y-0 left-[15%] right-[15%] rounded-full bg-forest/20" />
          <div
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface shadow-soft"
            style={{
              left: `${pos * 100}%`,
              background: m.status === "normal" ? "rgb(var(--forest))" : m.status === "low" ? "rgb(var(--amber))" : "rgb(var(--terra))",
            }}
          />
        </div>
      )}

      {m.note && <p className="mt-2 text-xs leading-relaxed text-ink-muted">{m.note}</p>}
    </div>
  );
}

function Sparkline({ points, status }: { points: { t: string; v: number }[]; status: string }) {
  const w = 56, h = 22;
  const vs = points.map((p) => p.v);
  const min = Math.min(...vs), max = Math.max(...vs);
  const span = max - min || 1;
  const pts = points
    .map((p, i) => `${(i / (points.length - 1)) * w},${h - 3 - ((p.v - min) / span) * (h - 6)}`)
    .join(" ");
  const c = status === "normal" ? "rgb(var(--forest))" : status === "low" ? "rgb(var(--amber))" : "rgb(var(--terra))";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[22px] w-14 shrink-0" aria-label={`${points.length}-panel trend`}>
      <polyline points={pts} fill="none" stroke={c} strokeWidth="1.5" strokeLinejoin="round" />
      <circle
        cx={w} cy={h - 3 - ((vs[vs.length - 1] - min) / span) * (h - 6)}
        r="2" fill={c}
      />
    </svg>
  );
}
