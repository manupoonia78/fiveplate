"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

export function BackButton({ fallback = "/feed" }: { fallback?: string }) {
  const router = useRouter();

  function go() {
    // Prefer history; if there's nothing to go back to, fall back to a sensible route.
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallback);
    }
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
