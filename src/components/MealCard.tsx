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

export default function MealCard({ meal }: { meal: MealForCard }) {
  const router = useRouter();
  const [liked, setLiked] = useState(meal.liked ?? false);
  const [saved, setSaved] = useState(meal.saved ?? false);
  const [likeCount, setLikeCount] = useState(meal.likeCount);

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
      className="bg-white rounded-2xl border border-line shadow-soft overflow-hidden mb-4 cursor-pointer hover:shadow-md transition focus-visible:ring-2 focus-visible:ring-amber/50 outline-none"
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

      {/* Image */}
      {meal.imageUrl && (
        <div className="bg-bg">
          <img src={meal.imageUrl} alt={meal.mealName} className="w-full aspect-[4/3] object-cover"/>
        </div>
      )}

      {/* Body */}
      <div className="px-4 pt-3 pb-4 space-y-3">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="font-semibold">{meal.mealName}</span>
            {meal.aiConfidence && <span className="pill text-[10px]">AI · {meal.aiConfidence}</span>}
          </div>
          {meal.sharedWith && meal.sharedWith.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-ink-muted mt-1">
              <Users className="w-3 h-3 text-forest"/>
              <span>Shared with</span>
              {meal.sharedWith.slice(0, 3).map((p, i) => (
                <span key={p.id}>
                  <Link href={`/u/${p.username}`} onClick={stop} className="font-semibold text-ink hover:text-amber">@{p.username}</Link>
                  {i < Math.min(meal.sharedWith!.length, 3) - 1 && <span>,</span>}
                </span>
              ))}
              {meal.sharedWith.length > 3 && <span>+{meal.sharedWith.length - 3} more</span>}
              <span className="text-ink-faint">· 1/{meal.sharedWith.length + 1} each</span>
            </div>
          )}
          {meal.caption && <p className="text-sm text-ink-muted mt-1">{meal.caption}</p>}
        </div>

        <div className="flex items-center justify-between bg-bg rounded-xl px-3 py-2">
          {(() => {
            // Display the FULL meal macros on the post; the per-eater split
            // still drives each user's intake totals (stored split in the DB).
            const eaters = (meal.sharedWith?.length ?? 0) + 1;
            return <>
              <Macro label="Cal" v={Math.round(meal.caloriesKcal * eaters)} c="#BA7517"/>
              <Sep/>
              <Macro label="Protein" v={`${Math.round(meal.proteinG * eaters)}g`} c="#0F6E56"/>
              <Sep/>
              <Macro label="Carbs" v={`${Math.round(meal.carbsG * eaters)}g`} c="#BA7517"/>
              <Sep/>
              <Macro label="Fat" v={`${Math.round(meal.fatG * eaters)}g`} c="#993C1D"/>
            </>;
          })()}
          {meal.mealType && <>
            <Sep/>
            <span className="text-[10px] font-semibold text-ink-muted bg-white rounded-full px-2 py-0.5 border border-line uppercase">{meal.mealType}</span>
          </>}
        </div>

        <div className="flex items-center gap-4 text-sm">
          <button onClick={toggleLike}
            className={`flex items-center gap-1.5 ${liked ? "text-terra" : "text-ink-muted hover:text-ink"}`}>
            <Heart className={`w-5 h-5 ${liked ? "fill-current" : ""}`}/> {likeCount}
          </button>
          <span className="flex items-center gap-1.5 text-ink-muted">
            <MessageCircle className="w-5 h-5"/> {meal.commentCount}
          </span>
          <button onClick={toggleSave}
            className={`ml-auto ${saved ? "text-amber" : "text-ink-muted hover:text-ink"}`} title="Save">
            <Bookmark className={`w-5 h-5 ${saved ? "fill-current" : ""}`}/>
          </button>
        </div>
      </div>
    </article>
  );
}

function Macro({ label, v, c }: { label: string; v: string | number; c: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-xs font-bold" style={{ color: c }}>{v}</span>
      <span className="text-[9px] text-ink-faint uppercase font-medium">{label}</span>
    </div>
  );
}
function Sep() { return <div className="w-px h-5 bg-line"/>; }
