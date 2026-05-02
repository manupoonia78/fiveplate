"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Loader2, Send, Heart, MessageCircle, Bookmark, Trophy, MapPin, Clock } from "lucide-react";
import { timeAgo } from "@/lib/utils";
import { BackButton } from "@/components/BackButton";
import { Avatar } from "@/components/Avatar";

const MEAL_TYPE_EMOJI: Record<string, string> = {
  BREAKFAST: "🌅", LUNCH: "☀️", DINNER: "🌙", SNACK: "🍪", DRINK: "🥤", DESSERT: "🍰",
};

export default function MealDetail() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [likeCount, setLikeCount] = useState(0);

  async function load() {
    const r = await fetch(`/api/meals/${id}`);
    const d = await r.json();
    setData(d);
    if (d.meal) {
      setLiked(false); // server doesn't tell us; user can re-tap
      setSaved(false);
      setLikeCount(d.meal.likeCount);
    }
  }
  useEffect(() => { load(); }, [id]);

  async function comment(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setPosting(true);
    await fetch(`/api/meals/${id}/comments`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    setText("");
    await load();
    setPosting(false);
  }

  async function toggleLike() {
    const next = !liked;
    setLiked(next); setLikeCount((c) => c + (next ? 1 : -1));
    const res = await fetch(`/api/meals/${id}/like`, { method: "POST" });
    if (!res.ok) { setLiked(!next); setLikeCount((c) => c + (next ? -1 : 1)); }
  }
  async function toggleSave() {
    const next = !saved;
    setSaved(next);
    const res = await fetch(`/api/meals/${id}/save`, { method: "POST" });
    if (!res.ok) setSaved(!next);
  }

  if (!data) return <div className="bg-white rounded-2xl border border-line p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto"/></div>;
  if (data.error) return <div className="bg-white rounded-2xl border border-line p-8 text-center text-ink-muted">Not found.</div>;

  const m = data.meal;
  return (
    <div className="-mx-4 -mt-4">
      {/* Full-bleed hero image */}
      <div className="relative">
        <div className="aspect-[4/3] bg-bg overflow-hidden relative">
          <img src={m.imageUrl} className="w-full h-full object-cover"/>
          <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink/40 to-transparent"/>
        </div>
        <div className="absolute top-3 left-3 z-10">
          <BackButton fallback="/feed"/>
        </div>
      </div>

      {/* Body */}
      <div className="px-4 pt-4 pb-32 space-y-4">
        {/* Title + author card overlapping hero */}
        <div className="bg-white rounded-2xl border border-line shadow-soft p-5 -mt-12 relative">
          <div className="flex items-center gap-3 mb-3">
            <Link href={`/u/${m.user.username}`}>
              <Avatar url={m.user.avatarUrl} name={m.user.displayName} size="md"/>
            </Link>
            <div className="flex-1 min-w-0">
              <Link href={`/u/${m.user.username}`} className="font-semibold text-sm">{m.user.displayName}</Link>
              <div className="text-xs text-ink-muted flex items-center gap-1.5">
                <Clock className="w-3 h-3"/> {timeAgo(m.createdAt)}
                {m.location && <><span>·</span><span className="flex items-center gap-0.5"><MapPin className="w-3 h-3"/>{m.location}</span></>}
              </div>
            </div>
          </div>

          <h1 className="font-display text-2xl font-bold leading-tight">{m.mealName}</h1>

          <div className="flex flex-wrap gap-1.5 mt-2">
            {m.cuisine && <span className="pill text-[10px]">{m.cuisine}</span>}
            {m.mealType && (
              <span className="pill text-[10px]">
                {MEAL_TYPE_EMOJI[m.mealType] ?? "🍽"} {m.mealType.toLowerCase()}
              </span>
            )}
            {m.aiConfidence && <span className="pill-forest text-[10px]">AI · {m.aiConfidence}</span>}
            {m.competition && (
              <Link href={`/competitions/${m.competition.id}`} className="pill-amber text-[10px]">
                <Trophy className="w-2.5 h-2.5"/> {m.competition.title}
              </Link>
            )}
            {m.isVegetarian && <span className="pill-forest text-[10px]">🌱 Veg</span>}
          </div>

          {m.caption && <p className="text-sm text-ink-muted mt-3 leading-relaxed">{m.caption}</p>}
        </div>

        {/* Macro cards */}
        <div className="grid grid-cols-4 gap-2">
          <MacroCard v={m.caloriesKcal} l="Calories" u="kcal" c="#BA7517" bg="bg-amber-light"/>
          <MacroCard v={Math.round(m.proteinG)} l="Protein" u="g" c="#0F6E56" bg="bg-forest-light"/>
          <MacroCard v={Math.round(m.carbsG)} l="Carbs" u="g" c="#BA7517" bg="bg-amber-light"/>
          <MacroCard v={Math.round(m.fatG)} l="Fat" u="g" c="#993C1D" bg="bg-terra-light"/>
        </div>

        {/* Sub-stats */}
        {(m.fiberG != null || m.sugarG != null || m.sodiumMg != null || m.servingSizeG != null) && (
          <div className="bg-white rounded-2xl border border-line shadow-soft p-4">
            <div className="text-[10px] text-ink-faint uppercase font-semibold tracking-wider mb-2">Nutrition details</div>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm">
              {m.servingSizeG != null && <Row label="Serving" v={`${Math.round(m.servingSizeG)}g`}/>}
              {m.fiberG != null && <Row label="Fiber" v={`${Math.round(m.fiberG)}g`}/>}
              {m.sugarG != null && <Row label="Sugar" v={`${Math.round(m.sugarG)}g`}/>}
              {m.sodiumMg != null && <Row label="Sodium" v={`${Math.round(m.sodiumMg)}mg`}/>}
            </div>
          </div>
        )}

        {m.mainIngredients?.length > 0 && (
          <div className="bg-white rounded-2xl border border-line shadow-soft p-4">
            <div className="text-[10px] text-ink-faint uppercase font-semibold tracking-wider mb-2">Ingredients</div>
            <div className="flex flex-wrap gap-1.5">
              {m.mainIngredients.map((i: string) => <span key={i} className="pill">{i}</span>)}
            </div>
          </div>
        )}

        {/* Comments */}
        <div>
          <div className="flex items-center gap-2 mb-2 px-1">
            <MessageCircle className="w-4 h-4 text-amber"/>
            <h2 className="font-display text-lg font-bold">Comments</h2>
            <span className="pill text-[10px]">{m.comments.length}</span>
          </div>
          <div className="bg-white rounded-2xl border border-line shadow-soft p-4">
            {m.comments.length === 0 && (
              <div className="text-sm text-ink-muted text-center py-3">Be the first to comment.</div>
            )}
            <div className="space-y-3">
              {m.comments.map((c: any) => (
                <div key={c.id} className="flex gap-3 text-sm">
                  <Link href={`/u/${c.user.username}`}>
                    <Avatar url={c.user.avatarUrl} name={c.user.displayName} size="xs"/>
                  </Link>
                  <div className="flex-1 bg-bg rounded-xl rounded-tl-md p-3">
                    <div className="flex items-baseline gap-1.5">
                      <Link href={`/u/${c.user.username}`} className="font-semibold text-xs">{c.user.displayName}</Link>
                      <span className="text-ink-faint text-[10px]">{timeAgo(c.createdAt)}</span>
                    </div>
                    <div className="text-ink mt-0.5">{c.text}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Sticky bottom action bar */}
      <div className="fixed bottom-16 inset-x-0 z-20 bg-white border-t border-line">
        <div className="max-w-lg mx-auto px-3 py-2 flex items-center gap-2">
          <button onClick={toggleLike}
            className={`flex flex-col items-center justify-center w-12 h-12 rounded-2xl transition ${
              liked ? "bg-terra-light text-terra" : "text-ink-muted hover:bg-bg"
            }`}>
            <Heart className={`w-5 h-5 ${liked ? "fill-current" : ""}`}/>
            <span className="text-[10px] font-bold">{likeCount}</span>
          </button>
          <form onSubmit={comment} className="flex-1 flex gap-2">
            <input
              className="flex-1 px-3.5 py-2.5 rounded-full border border-line bg-bg text-sm outline-none focus:border-ink/30 focus:ring-2 focus:ring-amber/20"
              maxLength={500}
              placeholder="Add a comment…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            {text.trim() && (
              <button className="btn-amber !p-0 w-11 h-11 shrink-0" disabled={posting}>
                {posting ? <Loader2 className="w-4 h-4 animate-spin"/> : <Send className="w-4 h-4"/>}
              </button>
            )}
          </form>
          <button onClick={toggleSave}
            className={`flex items-center justify-center w-11 h-11 rounded-2xl transition ${
              saved ? "bg-amber-light text-amber" : "text-ink-muted hover:bg-bg"
            }`}>
            <Bookmark className={`w-5 h-5 ${saved ? "fill-current" : ""}`}/>
          </button>
        </div>
      </div>
    </div>
  );
}

function MacroCard({ v, l, u, c, bg }: { v: number; l: string; u: string; c: string; bg: string }) {
  return (
    <div className={`${bg} rounded-2xl p-3 text-center`}>
      <div className="font-display text-xl font-bold tabular-nums leading-none" style={{ color: c }}>{v.toLocaleString()}</div>
      <div className="text-[10px] uppercase font-semibold mt-0.5" style={{ color: c, opacity: 0.7 }}>{l}</div>
      <div className="text-[9px] text-ink-faint">{u}</div>
    </div>
  );
}

function Row({ label, v }: { label: string; v: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-ink-muted">{label}</span>
      <span className="font-semibold tabular-nums">{v}</span>
    </div>
  );
}
