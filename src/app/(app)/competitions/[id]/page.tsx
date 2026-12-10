"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Trophy, Users, Clock, Loader2, MapPin, Trash2, AlertTriangle, Calendar, Target, Crown
} from "lucide-react";
import { BackButton } from "@/components/BackButton";
import { Avatar } from "@/components/Avatar";
import { formatDistanceToNowStrict } from "date-fns";
import { cn } from "@/lib/utils";

const TYPE_LABEL: Record<string, string> = {
  CALORIES: "Most calories", PROTEIN: "Most protein", CARBS: "Most carbs",
  FAT: "Most fat", MEAL_COUNT: "Most meals", CUSTOM_METRIC: "Custom",
};
const TYPE_COLOR: Record<string, string> = {
  CALORIES: "rgb(var(--amber))", PROTEIN: "rgb(var(--forest))", CARBS: "rgb(var(--terra))",
  FAT: "rgb(var(--plum))", MEAL_COUNT: "rgb(var(--ink))", CUSTOM_METRIC: "rgb(var(--ink-muted))",
};
const TYPE_UNIT: Record<string, string> = {
  CALORIES: "kcal", PROTEIN: "g", CARBS: "g", FAT: "g", MEAL_COUNT: "meals", CUSTOM_METRIC: "score",
};

export default function CompetitionDetail() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [me, setMe] = useState<{ id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function load() {
    const [c, m] = await Promise.all([
      fetch(`/api/competitions/${id}`).then((r) => r.json()),
      fetch(`/api/auth/me`).then((r) => r.json()),
    ]);
    setData(c);
    setMe(m.user);
  }
  useEffect(() => { load(); }, [id]);

  async function toggleJoin() {
    setBusy(true);
    await fetch(`/api/competitions/${id}/join`, { method: "POST" });
    await load();
    setBusy(false);
  }

  async function handleDelete() {
    setDeleting(true); setDeleteError(null);
    try {
      const res = await fetch(`/api/competitions/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setDeleteError(data.error || "Failed to delete");
        return;
      }
      router.push("/competitions");
      router.refresh();
    } finally { setDeleting(false); }
  }

  if (!data) return <div className="bg-surface rounded-2xl border border-line p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto"/></div>;
  if (data.error) return <div className="bg-surface rounded-2xl border border-line p-8 text-center text-ink-muted">Not found.</div>;

  const c = data.competition;
  const now = Date.now();
  const start = new Date(c.startDate).getTime();
  const end   = new Date(c.endDate).getTime();
  const ended = now > end;
  const notStarted = now < start;
  const total = end - start;
  const elapsed = Math.max(0, Math.min(total, now - start));
  const progress = total > 0 ? Math.round((elapsed / total) * 100) : 0;

  const accent = TYPE_COLOR[c.type] ?? "rgb(var(--amber))";
  const myRow = me ? c.participants.find((p: any) => p.user.id === me.id) : null;
  const myRank = myRow?.rank ?? null;
  const myScore = myRow?.score ?? 0;
  const target = c.targetMetric;

  return (
    <div className="-mx-4 -mt-4">
      {/* Hero */}
      <div className="relative">
        <div className="aspect-[16/9] relative overflow-hidden">
          {c.imageUrl ? (
            <img src={c.imageUrl} className="w-full h-full object-cover"/>
          ) : (
            <div className="w-full h-full"
              style={{ background: `linear-gradient(135deg, ${accent} 0%, rgb(var(--terra)) 100%)` }}/>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/30 to-transparent"/>
        </div>
        <div className="absolute top-3 left-3 z-10">
          <BackButton fallback="/competitions" variant="overlay"/>
        </div>
        <div className="absolute inset-x-0 bottom-0 px-4 pb-4 text-white">
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full"
              style={{ background: accent, color: "white" }}>
              {TYPE_LABEL[c.type] ?? c.type}
            </span>
            <span className="text-[10px] font-semibold px-2 py-1 rounded-full bg-white/15 backdrop-blur">{c.scope}</span>
            {c.city && (
              <span className="text-[10px] font-semibold px-2 py-1 rounded-full bg-white/15 backdrop-blur flex items-center gap-1">
                <MapPin className="w-2.5 h-2.5"/>{c.city}
              </span>
            )}
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight">{c.title}</h1>
          <p className="text-sm text-white/80 mt-1 line-clamp-2">{c.description}</p>
        </div>
      </div>

      {/* Body */}
      <div className="px-4 pt-4 pb-32">
        {/* Status bar with progress */}
        <div className="bg-surface rounded-2xl border border-line shadow-soft p-4 mb-3 -mt-6 relative">
          <div className="grid grid-cols-3 gap-3 mb-3">
            <Stat label="Joined" value={c.participantCount} icon={<Users className="w-3.5 h-3.5"/>}/>
            <Stat label={ended ? "Ended" : notStarted ? "Starts in" : "Time left"}
              value={formatDistanceToNowStrict(new Date(notStarted ? c.startDate : c.endDate))}
              icon={<Clock className="w-3.5 h-3.5"/>}/>
            <Stat label="Progress" value={`${progress}%`} icon={<Calendar className="w-3.5 h-3.5"/>}/>
          </div>
          {/* Timeline progress */}
          <div className="h-1.5 rounded-full bg-bg overflow-hidden">
            <div className="h-full transition-[width]"
              style={{ width: `${progress}%`, background: ended ? "rgb(var(--ink-faint))" : accent }}/>
          </div>
          <div className="flex justify-between text-[10px] text-ink-faint mt-1.5 font-semibold">
            <span>{new Date(c.startDate).toLocaleDateString("en", { month: "short", day: "numeric" })}</span>
            <span>{new Date(c.endDate).toLocaleDateString("en", { month: "short", day: "numeric" })}</span>
          </div>
        </div>

        {/* Your standing */}
        {data.joined && me && (
          <div className="rounded-2xl p-4 mb-3 text-white relative overflow-hidden"
            style={{ background: `linear-gradient(135deg, ${accent}, #0B0F12)` }}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] uppercase tracking-wider font-bold opacity-80">Your standing</div>
              {target && (
                <div className="text-[10px] uppercase tracking-wider font-semibold opacity-80">
                  Target {Math.round(target).toLocaleString()} {TYPE_UNIT[c.type]}
                </div>
              )}
            </div>
            <div className="flex items-baseline gap-3 mt-2 flex-wrap">
              <div className="font-display text-4xl font-bold leading-none">{myRank ? `#${myRank}` : "—"}</div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold tabular-nums leading-none">{Math.round(myScore).toLocaleString()}</span>
                <span className="text-[10px] uppercase tracking-wider opacity-80 font-semibold">{TYPE_UNIT[c.type]}</span>
              </div>
            </div>
            {target && (
              <div className="mt-3">
                <div className="h-1.5 bg-white/20 rounded-full overflow-hidden">
                  <div className="h-full bg-surface rounded-full transition-[width]"
                    style={{ width: `${Math.min(100, (myScore / target) * 100)}%` }}/>
                </div>
                <div className="flex justify-between text-[10px] mt-1 opacity-80 font-semibold">
                  <span>{Math.min(100, Math.round((myScore / target) * 100))}%</span>
                  <span>{Math.max(0, Math.round(target - myScore)).toLocaleString()} to go</span>
                </div>
              </div>
            )}
          </div>
        )}

        {c.rules && (
          <details className="bg-surface rounded-2xl border border-line shadow-soft p-4 mb-3 text-sm">
            <summary className="cursor-pointer font-semibold flex items-center gap-2">
              <Target className="w-4 h-4 text-pulse"/> Rules
            </summary>
            <p className="mt-2 whitespace-pre-wrap text-ink-muted">{c.rules}</p>
          </details>
        )}

        {/* Podium for top 3 */}
        {c.participants.length > 0 && (
          <>
            <div className="flex items-center gap-2 mt-4 mb-3 px-1">
              <Trophy className="w-4 h-4 text-pulse"/>
              <h2 className="font-display text-lg font-bold">Leaderboard</h2>
              <span className="ml-auto text-[10px] uppercase tracking-wider text-ink-faint font-semibold">
                by {TYPE_UNIT[c.type]}
              </span>
            </div>

            {c.participants.length >= 3 && <Podium top={c.participants.slice(0, 3)} unit={TYPE_UNIT[c.type]} accent={accent}/>}

            <div className="bg-surface rounded-2xl border border-line shadow-soft overflow-hidden">
              {c.participants.slice(c.participants.length >= 3 ? 3 : 0).map((p: any, i: number) => {
                const rank = i + (c.participants.length >= 3 ? 4 : 1);
                const isMe = me && p.user.id === me.id;
                return (
                  <Link key={p.id} href={`/u/${p.user.username}`}
                    className={cn(
                      "flex items-center gap-3 p-3 border-b border-line last:border-0 hover:bg-bg",
                      isMe && "bg-amber-light/40"
                    )}>
                    <div className="w-8 text-center text-xs font-bold text-ink-faint tabular-nums">#{rank}</div>
                    <Avatar url={p.user.avatarUrl} name={p.user.displayName} size="sm"/>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm truncate">
                        {p.user.displayName}
                        {isMe && <span className="ml-1.5 text-pulse text-[11px]">(you)</span>}
                      </div>
                      <div className="text-xs text-ink-muted">@{p.user.username}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold tabular-nums">{Math.round(p.score).toLocaleString()}</div>
                      <div className="text-[10px] text-ink-faint uppercase font-semibold">{TYPE_UNIT[c.type]}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}

        {c.participants.length === 0 && (
          <div className="bg-surface rounded-2xl border border-line p-6 text-center text-sm text-ink-muted">
            No one has scored yet. Be the first.
          </div>
        )}

        {/* Tagged meals */}
        {c.meals.length > 0 && (
          <>
            <h2 className="font-display text-lg font-bold mt-6 mb-3 px-1">Tagged meals</h2>
            <div className="grid grid-cols-3 gap-1.5">
              {c.meals.map((m: any) => (
                <Link key={m.id} href={`/meal/${m.id}`} className="aspect-square bg-bg rounded-lg overflow-hidden">
                  {m.imageUrl ? (
                    <img src={m.imageUrl} className="w-full h-full object-cover"/>
                  ) : (
                    <div className="w-full h-full bg-amber-light/50 grid place-items-center text-amber text-[10px] font-bold px-1 text-center">
                      <span className="line-clamp-3">{m.mealName}</span>
                    </div>
                  )}
                </Link>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Sticky bottom action bar */}
      <div className="fixed bottom-16 inset-x-0 z-20 bg-surface border-t border-line">
        <div className="max-w-lg mx-auto px-4 py-2.5 flex gap-2">
          <button onClick={toggleJoin} disabled={busy || ended || notStarted}
            className={cn(
              "flex-1 py-3",
              data.joined || ended || notStarted ? "btn-ghost" : "btn-amber"
            )}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin"/> :
              ended ? "Ended" :
              notStarted ? "Starts soon" :
              data.joined ? "Leave" : "Join competition"}
          </button>
          {data.isCreator && (
            <button onClick={() => setConfirmDelete(true)}
              className="btn-ghost text-terra hover:bg-terra-light px-4"
              title="Delete competition">
              <Trash2 className="w-4 h-4"/>
            </button>
          )}
        </div>
      </div>

      {/* Delete modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 backdrop-blur-sm p-6"
          onClick={(e) => e.target === e.currentTarget && !deleting && setConfirmDelete(false)}>
          <div className="bg-surface rounded-2xl border border-line shadow-soft p-6 w-full max-w-sm">
            <div className="w-12 h-12 rounded-2xl bg-terra-light text-terra grid place-items-center mb-3">
              <AlertTriangle className="w-6 h-6"/>
            </div>
            <h3 className="font-display text-xl font-bold mb-1">Delete this competition?</h3>
            <p className="text-sm text-ink-muted mb-4">
              This will remove "<span className="text-ink font-semibold">{c.title}</span>", its leaderboard, and untag {c.meals?.length ?? 0} meals. Tagged meals stay on user profiles. This can't be undone.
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

function Stat({ label, value, icon }: { label: string; value: string | number; icon: React.ReactNode }) {
  return (
    <div className="text-center">
      <div className="flex items-center justify-center gap-1 text-[10px] text-ink-faint uppercase font-semibold tracking-wider">
        {icon} {label}
      </div>
      <div className="font-bold text-sm mt-0.5 tabular-nums">{value}</div>
    </div>
  );
}

function Podium({ top, unit, accent }: { top: any[]; unit: string; accent: string }) {
  // Show 2nd, 1st, 3rd visual order; data order is rank 1, 2, 3.
  const order = [1, 0, 2];
  const heights = ["h-16", "h-20", "h-12"]; // visual height by display position
  return (
    <div className="grid grid-cols-3 items-end gap-2 mb-4">
      {order.map((idx, displayPos) => {
        const p = top[idx]; if (!p) return <div key={idx}/>;
        const rank = idx + 1;
        const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : "🥉";
        const isWinner = rank === 1;
        return (
          <Link key={p.id} href={`/u/${p.user.username}`}
            className={cn(
              "flex flex-col items-center text-center",
              displayPos === 1 && "scale-105"
            )}>
            <div className={cn("relative mb-2", isWinner && "")}>
              {isWinner && <Crown className="absolute -top-3 left-1/2 -translate-x-1/2 w-5 h-5 text-amber fill-amber rotate-[-12deg]"/>}
              <Avatar url={p.user.avatarUrl} name={p.user.displayName} size={isWinner ? "lg" : "md"}/>
            </div>
            <div className="text-xs font-semibold truncate max-w-full px-1">{p.user.displayName}</div>
            <div className="text-[10px] text-ink-muted">@{p.user.username}</div>
            <div className={cn(
              "w-full mt-2 rounded-t-xl flex flex-col items-center justify-end pb-1.5 pt-2 px-1 text-white",
              heights[displayPos]
            )} style={{ background: isWinner ? accent : "#3A342C" }}>
              <div className="text-base">{medal}</div>
              <div className="font-bold text-xs tabular-nums">{Math.round(p.score).toLocaleString()}</div>
              <div className="text-[8px] uppercase opacity-70 font-semibold">{unit}</div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
