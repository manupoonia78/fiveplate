"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Lock, Send, Heart, MessageCircle, Bookmark, Trophy, MapPin, Clock, Users, Trash2, AlertTriangle, Pencil } from "lucide-react";
import { timeAgo } from "@/lib/utils";
import { BackButton } from "@/components/BackButton";
import { Avatar } from "@/components/Avatar";
import { EditMealModal } from "@/components/EditMealModal";

const MEAL_TYPE_EMOJI: Record<string, string> = {
  BREAKFAST: "🌅", LUNCH: "☀️", DINNER: "🌙", SNACK: "🍪", DRINK: "🥤", DESSERT: "🍰",
};

export default function MealDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  async function load() {
    const r = await fetch(`/api/meals/${id}`);
    const d = await r.json();
    setData(d);
    if (d.meal) {
      setLiked(!!d.meal.liked);
      setSaved(!!d.meal.saved);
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

  async function handleDelete() {
    setDeleting(true); setDeleteError(null);
    try {
      const res = await fetch(`/api/meals/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setDeleteError(d.error || "Failed to delete");
        return;
      }
      router.push("/feed");
      router.refresh();
    } finally { setDeleting(false); }
  }

  if (!data) return <div className="bg-surface rounded-2xl border border-line p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto"/></div>;
  if (data.error) return <div className="bg-surface rounded-2xl border border-line p-8 text-center text-ink-muted">Not found.</div>;

  const m = data.meal;
  // Macros are stored split per-eater in the DB. The post should show the
  // FULL meal so the photo and the numbers agree; per-user intake still
  // uses the split values from the DB row.
  const eaters = (m.sharedWith?.length ?? 0) + 1;
  const full = {
    calories: Math.round((m.caloriesKcal ?? 0) * eaters),
    protein: Math.round((m.proteinG ?? 0) * eaters),
    carbs: Math.round((m.carbsG ?? 0) * eaters),
    fat: Math.round((m.fatG ?? 0) * eaters),
    serving: m.servingSizeG != null ? Math.round(m.servingSizeG * eaters) : null,
    fiber:   m.fiberG     != null ? Math.round(m.fiberG     * eaters) : null,
    sugar:   m.sugarG     != null ? Math.round(m.sugarG     * eaters) : null,
    sodium:  m.sodiumMg   != null ? Math.round(m.sodiumMg   * eaters) : null,
  };
  return (
    <div className="-mx-4 -mt-4">
      {/* Full-bleed hero image */}
      <div className="relative">
        <div className="aspect-[4/3] bg-bg overflow-hidden relative">
          {m.imageUrl ? (
            <img src={m.imageUrl} className="w-full h-full object-cover"/>
          ) : (
            <div className="w-full h-full bg-amber-light/40 grid place-items-center text-amber">
              <div className="font-display text-2xl font-bold px-6 text-center">{m.mealName}</div>
            </div>
          )}
          <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink/40 to-transparent"/>
        </div>
        <div className="absolute top-3 left-3 z-10">
          <BackButton fallback="/feed" variant="overlay"/>
        </div>
        {m.isMine && (
          <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
            <button
              onClick={() => setEditOpen(true)}
              aria-label="Edit meal"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 text-ink shadow-soft backdrop-blur ring-1 ring-black/5 hover:bg-surface active:scale-95 transition"
            >
              <Pencil className="w-4 h-4"/>
            </button>
            <button
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete meal"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 text-terra shadow-soft backdrop-blur ring-1 ring-black/5 hover:bg-surface active:scale-95 transition"
            >
              <Trash2 className="w-4 h-4"/>
            </button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="px-4 pt-4 pb-32 space-y-4">
        {/* Title + author card overlapping hero */}
        <div className="bg-surface rounded-2xl border border-line shadow-soft p-5 -mt-12 relative">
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

          {!m.isPublic && (
            <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-forest bg-forest-light px-2 py-1 rounded-full">
              <Lock className="w-3 h-3"/> Only you can see this meal
            </div>
          )}

          {m.sharedWith?.length > 0 && (
            <div className="mt-2 flex items-center gap-1.5 flex-wrap text-xs text-ink-muted">
              <Users className="w-3.5 h-3.5 text-forest"/>
              <span>Shared with</span>
              {m.sharedWith.map((p: any, i: number) => (
                <span key={p.id}>
                  <Link href={`/u/${p.username}`} className="font-semibold text-ink hover:text-pulse">@{p.username}</Link>
                  {i < m.sharedWith.length - 1 && <span>,</span>}
                </span>
              ))}
              <span className="text-ink-faint">· counts as 1/{m.sharedWith.length + 1} per person</span>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 mt-2">
            {m.cuisine && <span className="pill text-[10px]">{m.cuisine}</span>}
            {m.mealType && (
              <span className="pill text-[10px]">
                {MEAL_TYPE_EMOJI[m.mealType] ?? "🍽"} {m.mealType.toLowerCase()}
              </span>
            )}
            {m.aiConfidence
              ? <span className="pill-forest text-[10px]">✦ AI · {m.aiConfidence.toLowerCase()}</span>
              : <span className="pill text-[10px]">✎ manual</span>}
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
          <MacroCard v={full.calories} l="Calories" u="kcal" c="rgb(var(--amber))" bg="bg-amber-light"/>
          <MacroCard v={full.protein}  l="Protein"  u="g"    c="rgb(var(--forest))" bg="bg-forest-light"/>
          <MacroCard v={full.carbs}    l="Carbs"    u="g"    c="rgb(var(--terra))" bg="bg-terra-light"/>
          <MacroCard v={full.fat}      l="Fat"      u="g"    c="rgb(var(--plum))" bg="bg-plum-light"/>
        </div>

        {/* Sub-stats */}
        {(full.fiber != null || full.sugar != null || full.sodium != null || full.serving != null) && (
          <div className="bg-surface rounded-2xl border border-line shadow-soft p-4">
            <div className="text-[10px] text-ink-faint uppercase font-semibold tracking-wider mb-2">Nutrition details</div>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm">
              {full.serving != null && <Row label="Serving" v={`${full.serving}g`}/>}
              {full.fiber   != null && <Row label="Fiber"   v={`${full.fiber}g`}/>}
              {full.sugar   != null && <Row label="Sugar"   v={`${full.sugar}g`}/>}
              {full.sodium  != null && <Row label="Sodium"  v={`${full.sodium}mg`}/>}
            </div>
          </div>
        )}

        {m.mainIngredients?.length > 0 && (
          <div className="bg-surface rounded-2xl border border-line shadow-soft p-4">
            <div className="text-[10px] text-ink-faint uppercase font-semibold tracking-wider mb-2">Ingredients</div>
            <div className="flex flex-wrap gap-1.5">
              {m.mainIngredients.map((i: string) => <span key={i} className="pill">{i}</span>)}
            </div>
          </div>
        )}

        {/* Comments */}
        <div>
          <div className="flex items-center gap-2 mb-2 px-1">
            <MessageCircle className="w-4 h-4 text-pulse"/>
            <h2 className="font-display text-lg font-bold">Comments</h2>
            <span className="pill text-[10px]">{m.comments.length}</span>
          </div>
          <div className="bg-surface rounded-2xl border border-line shadow-soft p-4">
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
      <div className="fixed bottom-16 inset-x-0 z-20 bg-surface border-t border-line">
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
              className="flex-1 px-3.5 py-2.5 rounded-full border border-line bg-bg text-sm outline-none focus:border-ink/30 focus:ring-2 focus:ring-pulse/20"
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

      <EditMealModal
        open={editOpen}
        meal={m.isMine ? {
          id: m.id,
          caption: m.caption ?? null,
          location: m.location ?? null,
          mealType: m.mealType ?? null,
          cuisine: m.cuisine ?? null,
          isPublic: m.isPublic,
          competitionId: m.competitionId ?? null,
          caloriesKcal: m.caloriesKcal,
          proteinG: m.proteinG,
          carbsG: m.carbsG,
          fatG: m.fatG,
          fiberG: m.fiberG ?? null,
          sharedWith: m.sharedWith ?? [],
        } : null}
        onClose={() => setEditOpen(false)}
        onSaved={() => { load(); router.refresh(); }}
      />

      {/* Delete confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 backdrop-blur-sm p-6"
          onClick={(e) => e.target === e.currentTarget && !deleting && setConfirmDelete(false)}>
          <div className="bg-surface rounded-2xl border border-line shadow-soft p-6 w-full max-w-sm">
            <div className="w-12 h-12 rounded-2xl bg-terra-light text-terra grid place-items-center mb-3">
              <AlertTriangle className="w-6 h-6"/>
            </div>
            <h3 className="font-display text-xl font-bold mb-1">Delete this meal?</h3>
            <p className="text-sm text-ink-muted mb-4">
              "<span className="text-ink font-semibold">{m.mealName}</span>" will be removed from your log along with its likes and comments. This can't be undone.
              {m.sharedWith?.length > 0 && <> Your friends' shared copies stay on their profiles.</>}
            </p>
            {deleteError && <div className="text-sm text-terra bg-terra-light rounded-xl px-3 py-2 border border-terra/20 mb-3">{deleteError}</div>}
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(false)} disabled={deleting} className="btn-ghost flex-1">Cancel</button>
              <button onClick={handleDelete} disabled={deleting} className="btn-danger flex-1">
                {deleting ? <><Loader2 className="w-4 h-4 animate-spin"/> Deleting…</> : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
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
