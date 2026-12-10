"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, MessageCircle, Bookmark, Trophy, Users } from "lucide-react";
import { useState } from "react";
import { timeAgo } from "@/lib/utils";
import { Avatar } from "@/components/Avatar";

export type MealForCard = {
  id: string;
  imageUrl: string | null;
  caption?: string | null;
  mealName: string;
  mealType?: string | null;
  cuisine?: string | null;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  aiConfidence?: string | null;
  // Coffee logs render a caffeine chip instead of leaning on near-zero macros.
  kind?: "MEAL" | "COFFEE" | null;
  caffeineMg?: number | null;
  servingMl?: number | null;
  likeCount: number;
  commentCount: number;
  saveCount: number;
  createdAt: string;
  liked?: boolean;
  saved?: boolean;
  user: { username: string; displayName: string; avatarUrl?: string | null };
  competition?: { id: string; title: string } | null;
  sharedWith?: { id: string; username: string; displayName: string; avatarUrl?: string | null }[];
};

// Stop a click from bubbling to the card's onClick (so nested links/buttons
// don't also trigger a navigation to the meal page).
function stop(e: React.SyntheticEvent) { e.stopPropagation(); }

// Every post declares its data source the same way: AI-analyzed logs show
// the model's confidence, hand-entered logs say so. One chip, one place —
// no more guessing why some posts have a badge and others don't.
function SourceChip({ aiConfidence, onImage = false }: { aiConfidence?: string | null; onImage?: boolean }) {
  const isAI = !!aiConfidence;
  const text = isAI ? `✦ AI · ${aiConfidence!.toLowerCase()}` : "✎ manual";
  if (onImage) {
    return (
      <span className={`absolute right-3 top-3 rounded-full bg-black/45 px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-widest backdrop-blur-sm ${
        isAI ? "text-emerald-300" : "text-white/75"}`}>
        {text}
      </span>
    );
  }
  return (
    <span className={`absolute right-3 top-3 rounded-full bg-surface/70 px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-widest backdrop-blur-sm ${
      isAI ? "text-forest" : "text-ink-muted"}`}>
      {text}
    </span>
  );
}

// Stand-in art for logs saved without a photo.
const MEAL_EMOJI: Record<string, string> = {
  BREAKFAST: "🍳", LUNCH: "🍛", DINNER: "🍽️",
  SNACK: "🥨", DRINK: "🥤", DESSERT: "🍰",
};

export default function MealCard({ meal }: { meal: MealForCard }) {
  const router = useRouter();
  const [liked, setLiked] = useState(meal.liked ?? false);
  const [saved, setSaved] = useState(meal.saved ?? false);
  const [likeCount, setLikeCount] = useState(meal.likeCount);
  const isCoffee = meal.kind === "COFFEE";

  async function toggleLike(e: React.MouseEvent) {
    stop(e);
    const next = !liked;
    setLiked(next); setLikeCount((c) => c + (next ? 1 : -1));
    const res = await fetch(`/api/meals/${meal.id}/like`, { method: "POST" });
    if (!res.ok) { setLiked(!next); setLikeCount((c) => c + (next ? -1 : 1)); }
  }
  async function toggleSave(e: React.MouseEvent) {
    stop(e);
    const next = !saved;
    setSaved(next);
    const res = await fetch(`/api/meals/${meal.id}/save`, { method: "POST" });
    if (!res.ok) setSaved(!next);
  }

  function openMeal() {
    router.push(`/meal/${meal.id}`);
  }

  // Keyboard a11y — Enter/Space on the card opens the meal.
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" || e.key === " ") {
      // Only fire when the card itself is focused, not a nested control.
      if (e.target === e.currentTarget) {
        e.preventDefault();
        openMeal();
      }
    }
  }

  return (
    <article
      role="link"
      tabIndex={0}
      onClick={openMeal}
      onKeyDown={onKeyDown}
      className="bg-surface rounded-2xl border border-line shadow-soft overflow-hidden mb-4 cursor-pointer hover:shadow-lift hover:border-pulse/25 transition focus-visible:ring-2 focus-visible:ring-pulse/50 outline-none"
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3">
        <Link href={`/u/${meal.user.username}`} onClick={stop}>
          <Avatar url={meal.user.avatarUrl} name={meal.user.displayName} size="md"/>
        </Link>
        <div className="flex-1 min-w-0">
          <Link href={`/u/${meal.user.username}`} onClick={stop} className="font-semibold text-sm hover:underline">
            {meal.user.displayName}
          </Link>
          <div className="text-xs text-ink-muted">@{meal.user.username} · {timeAgo(meal.createdAt)}</div>
        </div>
        {meal.competition && (
          <Link href={`/competitions/${meal.competition.id}`} onClick={stop}
            className="pill-amber max-w-[120px] truncate">
            <Trophy className="w-3 h-3 shrink-0"/> <span className="truncate">{meal.competition.title}</span>
          </Link>
        )}
      </div>

      {/* Image, or a woven-gradient stand-in so text-only logs still have a
          visual anchor in the feed instead of a blank gap. */}
      {meal.imageUrl ? (
        <div className="relative bg-elevated">
          <img
            src={meal.imageUrl}
            alt={meal.mealName}
            loading="lazy"
            decoding="async"
            className="w-full aspect-[4/3] object-cover"
          />
          {/* Bottom scrim keeps the chips legible on any photo */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" />
          {meal.mealType && (
            <span className="absolute left-3 top-3 rounded-full bg-black/45 px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-widest text-white backdrop-blur-sm">
              {meal.mealType}
            </span>
          )}
          <SourceChip aiConfidence={meal.aiConfidence} onImage/>
          {meal.cuisine && (
            <span className="absolute bottom-3 left-3 rounded-full bg-white/20 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-sm">
              {meal.cuisine}
            </span>
          )}
        </div>
      ) : (
        <div
          aria-hidden
          className="relative flex h-24 items-center justify-center overflow-hidden"
          style={{
            background: isCoffee
              ? "linear-gradient(120deg, rgb(var(--plum) / .18), rgb(var(--terra) / .16))"
              : "linear-gradient(120deg, rgb(var(--amber) / .18), rgb(var(--forest) / .14))",
          }}
        >
          <span className="text-4xl opacity-70">{isCoffee ? "☕" : MEAL_EMOJI[meal.mealType ?? ""] ?? "🍽️"}</span>
          {meal.mealType && !isCoffee && (
            <span className="absolute left-3 top-3 rounded-full bg-surface/70 px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-widest text-ink-muted backdrop-blur-sm">
              {meal.mealType}
            </span>
          )}
          <SourceChip aiConfidence={meal.aiConfidence}/>
        </div>
      )}

      {/* Body */}
      <div className="px-4 pt-3 pb-4 space-y-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="font-display font-semibold">{meal.mealName}</span>
            {isCoffee && meal.caffeineMg != null && (
              <span className="pill-plum text-[10px] tnum">
                ☕ {meal.caffeineMg}mg{meal.servingMl ? ` · ${meal.servingMl}ml` : ""}
              </span>
            )}
          </div>
          {meal.sharedWith && meal.sharedWith.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-ink-muted mt-1">
              <Users className="w-3 h-3 text-forest"/>
              <span>Shared with</span>
              {meal.sharedWith.slice(0, 3).map((p, i) => (
                <span key={p.id}>
                  <Link href={`/u/${p.username}`} onClick={stop} className="font-semibold text-ink hover:text-pulse">@{p.username}</Link>
                  {i < Math.min(meal.sharedWith!.length, 3) - 1 && <span>,</span>}
                </span>
              ))}
              {meal.sharedWith.length > 3 && <span>+{meal.sharedWith.length - 3} more</span>}
              <span className="text-ink-faint">· 1/{meal.sharedWith.length + 1} each</span>
            </div>
          )}
          {meal.caption && <p className="text-sm text-ink-muted mt-1">{meal.caption}</p>}
        </div>

        {(() => {
          // Display the FULL meal macros on the post; the per-eater split
          // still drives each user's intake totals (stored split in the DB).
          const eaters = (meal.sharedWith?.length ?? 0) + 1;
          return (
            <div className="grid grid-cols-4 gap-1.5">
              <Macro label="kcal" v={Math.round(meal.caloriesKcal * eaters)} cls="bg-amber-light text-amber"/>
              <Macro label="protein" v={`${Math.round(meal.proteinG * eaters)}g`} cls="bg-forest-light text-forest"/>
              <Macro label="carbs" v={`${Math.round(meal.carbsG * eaters)}g`} cls="bg-terra-light text-terra"/>
              <Macro label="fat" v={`${Math.round(meal.fatG * eaters)}g`} cls="bg-plum-light text-plum"/>
            </div>
          );
        })()}

        <div className="flex items-center gap-2 text-sm">
          <button onClick={toggleLike}
            className={`tnum flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
              liked ? "bg-terra-light text-terra" : "bg-elevated text-ink-muted hover:text-ink"}`}>
            <Heart className={`w-4 h-4 ${liked ? "fill-current" : ""}`}/> {likeCount}
          </button>
          <span className="tnum flex items-center gap-1.5 rounded-full bg-elevated px-3 py-1.5 text-xs font-semibold text-ink-muted">
            <MessageCircle className="w-4 h-4"/> {meal.commentCount}
          </span>
          <button onClick={toggleSave} title="Save"
            className={`ml-auto grid h-8 w-8 place-items-center rounded-full transition active:scale-95 ${
              saved ? "bg-amber-light text-amber" : "bg-elevated text-ink-muted hover:text-ink"}`}>
            <Bookmark className={`w-4 h-4 ${saved ? "fill-current" : ""}`}/>
          </button>
        </div>
      </div>
    </article>
  );
}

function Macro({ label, v, cls }: { label: string; v: string | number; cls: string }) {
  return (
    <div className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 ${cls}`}>
      <span className="tnum text-xs font-bold">{v}</span>
      <span className="font-mono text-[8px] uppercase tracking-wider opacity-70">{label}</span>
    </div>
  );
}
