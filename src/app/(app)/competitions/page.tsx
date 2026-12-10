"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Plus, Trophy, Users, Clock, MapPin, Flame, Sparkles } from "lucide-react";
import { formatDistanceToNow, formatDistanceToNowStrict } from "date-fns";
import { cn } from "@/lib/utils";
import { CompeteToggle } from "@/components/CompeteToggle";

type Comp = {
  id: string;
  title: string;
  description: string;
  imageUrl?: string | null;
  type: string;
  scope: string;
  city?: string | null;
  startDate: string;
  endDate: string;
  participantCount: number;
  joined: boolean;
  creator: { username: string; displayName: string };
};

type Tab = "ACTIVE" | "JOINED" | "ENDED";

const TYPE_LABEL: Record<string, string> = {
  CALORIES: "Most calories", PROTEIN: "Most protein", CARBS: "Most carbs",
  FAT: "Most fat", MEAL_COUNT: "Most meals", CUSTOM_METRIC: "Custom",
};

const TYPE_COLOR: Record<string, string> = {
  CALORIES: "rgb(var(--amber))", PROTEIN: "rgb(var(--forest))", CARBS: "rgb(var(--terra))",
  FAT: "rgb(var(--plum))", MEAL_COUNT: "rgb(var(--ink))", CUSTOM_METRIC: "rgb(var(--ink-muted))",
};

export default function CompetitionsPage() {
  const [tab, setTab] = useState<Tab>("ACTIVE");
  const [active, setActive] = useState<Comp[]>([]);
  const [ended, setEnded] = useState<Comp[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetch("/api/competitions?status=ACTIVE").then((r) => r.json()),
      fetch("/api/competitions?status=ENDED").then((r) => r.json()),
    ]).then(([a, e]) => {
      setActive(a.competitions || []);
      setEnded(e.competitions || []);
    }).finally(() => setLoading(false));
  }, []);

  const joinedActive = useMemo(() => active.filter((c) => c.joined), [active]);
  const list = tab === "ACTIVE" ? active : tab === "JOINED" ? joinedActive : ended;

  return (
    <div>
      <CompeteToggle active="compete"/>

      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div>
          <h1 className="font-display text-2xl font-bold leading-tight">Competitions</h1>
          <p className="text-xs text-ink-muted">Join challenges. Climb leaderboards.</p>
        </div>
        <Link href="/competitions/new" className="btn-amber text-sm py-2.5 px-4 shadow-md">
          <Plus className="w-4 h-4"/> New
        </Link>
      </div>

      {/* "Your active" strip — horizontal scroll cards */}
      {joinedActive.length > 0 && tab === "ACTIVE" && (
        <section className="mb-4">
          <div className="flex items-center gap-1.5 mb-2 px-1">
            <Sparkles className="w-3.5 h-3.5 text-pulse"/>
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink-muted">Your active</h2>
            <span className="pill-amber text-[10px]">{joinedActive.length}</span>
          </div>
          <div className="flex gap-3 overflow-x-auto -mx-4 px-4 pb-1 snap-x snap-mandatory">
            {joinedActive.map((c) => <ActiveCardCompact key={c.id} c={c}/>)}
          </div>
        </section>
      )}

      {/* Tabs with counts */}
      <div className="grid grid-cols-3 gap-1 bg-surface border border-line rounded-2xl p-1 mb-4">
        <TabBtn active={tab === "ACTIVE"} onClick={() => setTab("ACTIVE")} label="Active" count={active.length}/>
        <TabBtn active={tab === "JOINED"} onClick={() => setTab("JOINED")} label="Joined" count={joinedActive.length}/>
        <TabBtn active={tab === "ENDED"} onClick={() => setTab("ENDED")} label="Ended"  count={ended.length}/>
      </div>

      {loading && <div className="py-8 text-center text-ink-faint text-sm">Loading…</div>}

      {!loading && list.length === 0 && (
        <EmptyState
          tab={tab}
          hasActive={active.length > 0}
        />
      )}

      <div className="space-y-3">
        {list.map((c) => <CompetitionCard key={c.id} c={c}/>)}
      </div>
    </div>
  );
}

/* ─────────── Components ─────────── */

function TabBtn({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button onClick={onClick}
      className={cn(
        "flex flex-col items-center justify-center py-2 rounded-xl transition",
        active ? "bg-ink text-bg" : "text-ink-muted hover:text-ink"
      )}>
      <span className="text-[10px] uppercase tracking-wider font-semibold opacity-70">{label}</span>
      <span className="font-bold text-sm leading-none mt-0.5">{count}</span>
    </button>
  );
}

function ActiveCardCompact({ c }: { c: Comp }) {
  const ms = new Date(c.endDate).getTime() - Date.now();
  const ending = ms < 24 * 60 * 60 * 1000;
  return (
    <Link href={`/competitions/${c.id}`}
      className="snap-start shrink-0 w-64 bg-ink text-bg rounded-2xl shadow-md overflow-hidden relative">
      <div className="absolute inset-0 opacity-25" style={{
        background: c.imageUrl
          ? `url(${c.imageUrl}) center/cover`
          : `linear-gradient(135deg, ${TYPE_COLOR[c.type]} 0%, rgb(var(--terra)) 100%)`,
      }}/>
      <div className="relative p-4">
        <div className="flex items-center gap-1.5 mb-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-pulse text-white">
            {TYPE_LABEL[c.type] ?? c.type}
          </span>
          {ending && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500 text-white animate-pulse">Ending soon</span>}
        </div>
        <div className="font-display font-bold text-base leading-tight line-clamp-2 min-h-[2.5em]">{c.title}</div>
        <div className="flex items-center justify-between mt-3 text-[11px] text-white/70">
          <span className="flex items-center gap-1"><Users className="w-3 h-3"/>{c.participantCount}</span>
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3"/>
            {formatDistanceToNowStrict(new Date(c.endDate))} left
          </span>
        </div>
      </div>
    </Link>
  );
}

function CompetitionCard({ c }: { c: Comp }) {
  const now = Date.now();
  const start = new Date(c.startDate).getTime();
  const end = new Date(c.endDate).getTime();
  const ended = now > end;
  const notStarted = now < start;
  const total = end - start;
  const elapsed = Math.max(0, Math.min(total, now - start));
  const pct = total > 0 ? Math.round((elapsed / total) * 100) : 0;
  const endingSoon = !ended && end - now < 24 * 60 * 60 * 1000;

  return (
    <Link href={`/competitions/${c.id}`}
      className="block bg-surface rounded-2xl border border-line shadow-soft overflow-hidden active:scale-[0.99] transition hover:shadow-md">
      <div className="flex">
        <div className="w-28 h-28 shrink-0 relative overflow-hidden">
          {c.imageUrl ? (
            <img src={c.imageUrl} className="w-full h-full object-cover"/>
          ) : (
            <div className="w-full h-full grid place-items-center"
              style={{ background: `linear-gradient(135deg, ${TYPE_COLOR[c.type]}33, ${TYPE_COLOR[c.type]}11)` }}>
              <Trophy className="w-9 h-9" style={{ color: TYPE_COLOR[c.type] }}/>
            </div>
          )}
          {c.joined && (
            <span className="absolute top-1.5 left-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-forest text-white">JOINED</span>
          )}
        </div>

        <div className="flex-1 p-3 min-w-0">
          <div className="flex items-center gap-1.5 mb-1 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
              style={{ background: `${TYPE_COLOR[c.type]}1a`, color: TYPE_COLOR[c.type] }}>
              {TYPE_LABEL[c.type] ?? c.type}
            </span>
            {endingSoon && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-100 text-red-600 flex items-center gap-0.5">
                <Flame className="w-2.5 h-2.5"/> Ending soon
              </span>
            )}
            {ended && <span className="pill text-[10px]">Ended</span>}
          </div>
          <div className="font-semibold text-sm leading-tight truncate">{c.title}</div>
          <p className="text-xs text-ink-muted line-clamp-1 mt-0.5">{c.description}</p>

          <div className="flex items-center gap-3 mt-2 text-[11px] text-ink-faint">
            <span className="flex items-center gap-0.5"><Users className="w-3 h-3"/>{c.participantCount}</span>
            {c.city && <span className="flex items-center gap-0.5"><MapPin className="w-3 h-3"/>{c.city}</span>}
            <span className="flex items-center gap-0.5">
              <Clock className="w-3 h-3"/>
              {ended
                ? `Ended ${formatDistanceToNow(new Date(c.endDate), { addSuffix: true })}`
                : notStarted
                ? `Starts in ${formatDistanceToNowStrict(new Date(c.startDate))}`
                : `${formatDistanceToNowStrict(new Date(c.endDate))} left`}
            </span>
          </div>
        </div>
      </div>

      {/* Progress bar at bottom */}
      {!notStarted && (
        <div className="h-1 bg-bg">
          <div className="h-full transition-[width]"
            style={{
              width: `${pct}%`,
              background: ended ? "rgb(var(--ink-faint))" : TYPE_COLOR[c.type],
            }}/>
        </div>
      )}
    </Link>
  );
}

function EmptyState({ tab, hasActive }: { tab: Tab; hasActive: boolean }) {
  if (tab === "JOINED") {
    return (
      <div className="bg-surface rounded-2xl border border-line p-8 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-pulse-light text-pulse grid place-items-center mb-3">
          <Trophy className="w-7 h-7"/>
        </div>
        <div className="font-display text-lg font-bold mb-1">Not in a competition yet</div>
        <p className="text-sm text-ink-muted mb-4">Join an active challenge or start your own.</p>
        {hasActive && (
          <p className="text-xs text-ink-faint">Tap "Active" to browse what's open right now.</p>
        )}
      </div>
    );
  }
  if (tab === "ENDED") {
    return (
      <div className="bg-surface rounded-2xl border border-line p-8 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-bg text-ink-muted grid place-items-center mb-3">
          <Trophy className="w-7 h-7"/>
        </div>
        <div className="font-semibold text-sm">No past competitions yet.</div>
      </div>
    );
  }
  return (
    <div className="bg-surface rounded-2xl border border-line p-8 text-center">
      <div className="text-4xl mb-2">🏆</div>
      <div className="font-display text-lg font-bold mb-1">No active competitions</div>
      <p className="text-sm text-ink-muted mb-4">Be the first to start one.</p>
      <Link href="/competitions/new" className="btn-amber inline-flex">
        <Plus className="w-4 h-4"/> Create competition
      </Link>
    </div>
  );
}
