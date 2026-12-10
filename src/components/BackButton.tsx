"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

type Props = { fallback?: string; variant?: "inline" | "overlay" };

export function BackButton({ fallback = "/feed", variant = "inline" }: Props) {
  const router = useRouter();

  function go() {
    // Prefer history; if there's nothing to go back to, fall back to a sensible route.
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallback);
    }
  }

  // Overlay variant: a circular blurred pill that stays legible over photos
  // and dark gradients (used on hero images for posts/competitions).
  if (variant === "overlay") {
    return (
      <button
        type="button"
        onClick={go}
        aria-label="Go back"
        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 text-ink shadow-soft backdrop-blur ring-1 ring-black/5 hover:bg-surface active:scale-95 transition"
      >
        <ChevronLeft className="w-5 h-5"/>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={go}
      aria-label="Go back"
      className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink mb-3 -ml-1 px-1 py-0.5 rounded"
    >
      <ChevronLeft className="w-4 h-4"/> Back
    </button>
  );
}
