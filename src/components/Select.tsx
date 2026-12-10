"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type SelectOption = {
  value: string;
  label: string;
  hint?: string;
};

const TOP_NAV = 56;        // h-14
const BOTTOM_NAV = 64;     // h-16
const GAP = 8;             // breathing room around dropdown
const PER_OPTION = 56;     // generous estimate so we don't underestimate height

export function Select({
  value,
  onChange,
  options,
  placeholder = "Select…",
  className,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [coords, setCoords] = useState<{
    top: number; left: number; width: number; maxHeight: number; placeAbove: boolean;
  } | null>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => { setMounted(true); }, []);

  // Compute fixed coordinates for the dropdown so it escapes any ancestor.
  function recompute() {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const vh = window.innerHeight;
    const spaceBelow = vh - rect.bottom - BOTTOM_NAV - GAP;
    const spaceAbove = rect.top - TOP_NAV - GAP;
    const wantHeight = Math.min(options.length * PER_OPTION + 8, 320);

    // Prefer above when bottom is tight; otherwise below.
    const fitsBelow = wantHeight <= spaceBelow;
    const fitsAbove = wantHeight <= spaceAbove;
    let placeAbove: boolean;
    if (fitsBelow && !fitsAbove) placeAbove = false;
    else if (fitsAbove && !fitsBelow) placeAbove = true;
    else if (!fitsAbove && !fitsBelow) placeAbove = spaceAbove > spaceBelow;
    else placeAbove = spaceBelow < 200; // both fit — flip up only if below is tight

    const maxHeight = Math.max(120, placeAbove ? Math.min(wantHeight, spaceAbove) : Math.min(wantHeight, spaceBelow));
    const top = placeAbove
      ? Math.max(TOP_NAV + GAP, rect.top - GAP - maxHeight)
      : rect.bottom + GAP;
    setCoords({ top, left: rect.left, width: rect.width, maxHeight, placeAbove });
  }

  useLayoutEffect(() => { if (open) recompute(); /* eslint-disable-next-line */ }, [open]);

  useEffect(() => {
    if (!open) return;
    function onScrollOrResize() { recompute(); }
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
    // eslint-disable-next-line
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const t = e.target as Node;
      if (!wrapRef.current?.contains(t) && !listRef.current?.contains(t)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { setOpen(false); btnRef.current?.focus(); }
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) setActiveIdx(Math.max(0, options.findIndex((o) => o.value === value)));
  }, [open, options, value]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      setActiveIdx((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" || e.key === " ") {
      if (!open) { e.preventDefault(); setOpen(true); return; }
      if (activeIdx >= 0 && options[activeIdx]) {
        e.preventDefault();
        onChange(options[activeIdx].value);
        setOpen(false);
      }
    }
  }

  const dropdown = (
    open && coords && (
      <div
        ref={listRef}
        role="listbox"
        style={{
          position: "fixed",
          top: coords.top,
          left: coords.left,
          width: coords.width,
          maxHeight: coords.maxHeight,
          zIndex: 9999,
        }}
        className="overflow-auto bg-surface rounded-xl border border-line shadow-lg p-1"
      >
        {options.map((opt, i) => {
          const isSelected = opt.value === value;
          const isActive = i === activeIdx;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={isSelected}
              onMouseEnter={() => setActiveIdx(i)}
              onClick={() => { onChange(opt.value); setOpen(false); }}
              className={cn(
                "w-full flex items-center justify-between gap-3 text-left px-3 py-2.5 rounded-lg text-sm",
                isActive && "bg-amber-light",
                isSelected ? "text-pulse font-semibold" : "text-ink"
              )}
            >
              <div className="min-w-0">
                <div className="truncate">{opt.label}</div>
                {opt.hint && <div className="text-[11px] text-ink-faint truncate">{opt.hint}</div>}
              </div>
              {isSelected && <Check className="w-4 h-4 shrink-0" />}
            </button>
          );
        })}
      </div>
    )
  );

  return (
    <div ref={wrapRef} className={cn("relative", className)}>
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        onKeyDown={handleKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          "w-full flex items-center justify-between gap-2 px-3.5 py-2.5",
          "rounded-xl border border-line bg-surface text-sm",
          "outline-none transition focus:border-ink/30 focus:ring-2 focus:ring-pulse/20",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          open && "border-ink/30 ring-2 ring-pulse/20"
        )}
      >
        <span className={cn("truncate text-left", !selected && "text-ink-faint")}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className={cn("w-4 h-4 text-ink-muted shrink-0 transition-transform", open && "rotate-180")} />
      </button>

      {/* Render dropdown into document.body so no ancestor can clip or stack-clip it. */}
      {mounted && dropdown && createPortal(dropdown, document.body)}
    </div>
  );
}
