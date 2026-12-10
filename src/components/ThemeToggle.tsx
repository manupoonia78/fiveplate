"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

// The <html class="dark"> is set pre-paint by the inline script in layout.tsx,
// so on mount we read the DOM rather than re-deriving from storage.
export function ThemeToggle({ className = "" }: { className?: string }) {
  const [dark, setDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    setMounted(true);
  }, []);

  function toggle() {
    const root = document.documentElement;
    const next = !root.classList.contains("dark");

    // Only animate colors for the duration of the swap — a permanent global
    // transition would make every hover feel sluggish.
    root.classList.add("theme-transition");
    root.classList.toggle("dark", next);
    try { localStorage.setItem("fp-theme", next ? "dark" : "light"); } catch {}
    setDark(next);
    window.setTimeout(() => root.classList.remove("theme-transition"), 300);
  }

  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={`relative grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink-muted transition hover:text-ink hover:border-ink/20 ${className}`}
    >
      {/* Render neutral until mounted so SSR and client markup agree. */}
      {mounted && (dark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />)}
    </button>
  );
}
