"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Flame, Users as UsersIcon, Globe, Zap, Drumstick, Wheat, Droplet, UtensilsCrossed, Crown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/Avatar";
import { CompeteToggle } from "@/components/CompeteToggle";
import { Select } from "@/components/Select";

type Metric = "calories" | "protein" | "carbs" | "fat" | "meals";
type Period = "week" | "month" | "alltime";
type Audience = "all" | "friends";

const METRICS: { id: Metric; label: string; unit: string; icon: any; color: string }[] = [
  { id: "calories", label: "Calories", unit: "kcal", icon: Zap,             color: "rgb(var(--amber))" },
  { id: "protein",  label: "Protein",  unit: "g",    icon: Drumstick,       color: "rgb(var(--forest))" },
  { id: "carbs",    label: "Carbs",    unit: "g",    icon: Wheat,           color: "rgb(var(--terra))" },
  { id: "fat",      label: "Fat",      unit: "g",    icon: Droplet,         color: "rgb(var(--plum))" },
  { id: "meals",    label: "Meals",    unit: "logs", icon: UtensilsCrossed, color: "rgb(var(--ink))" },
];

export default function LeaderboardPage() {
  const [metric, setMetric] = useState<Metric>("calories");
  const [period, setPeriod] = useState<Period>("week");
  const [audience, setAudience] = useState<Audience>("all");
  const [city, setCity] = useState("");
  const [users, setUsers] = useState<any[]>([]);
  const [meId, setMeId] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const q = new URLSearchParams({ metric, period, audience });
    if (city) q.set("city", city);
    fetch(`/api/leaderboard?${q}`).then(async (r) => {
      const d = await r.json();
      if (r.status === 401) { setNeedsLogin(true); setUsers([]); return; }
      setNeedsLogin(false);
      setUsers(d.leaderboard || []);
      setMeId(d.meId ?? null);
    }).finally(() => setLoading(false));
  }, [metric, period, audience, city]);

  const meta = METRICS.find((m) => m.id === metric)!;
  const M = meta.icon;

  return (
    <div>
      <CompeteToggle active="ranks"/>

      <h1 className="font-display text-2xl font-bold mb-1">Ranks</h1>
      <p className="text-ink-muted text-sm mb-4">Ranked by what you actually ate.</p>

      {/* Audience: All / Friends */}
      <div className="flex gap-1 bg-bg rounded-full p-1 mb-3">
        <AudienceTab id="all" current={audience} onPick={setAudience}
          icon={<Globe className="w-3.5 h-3.5"/>} label="Everyone"/>
        <AudienceTab id="friends" current={audience} onPick={setAudience}
          icon={<UsersIcon className="w-3.5 h-3.5"/>} label="Friends"/>
      </div>

      {/* Metric tabs — fit in one row, no scroll */}
      <div className="grid grid-cols-5 gap-1 bg-surface border border-line rounded-2xl p-1 mb-3">
        {METRICS.map((m) => {
          const Icon = m.icon;
          const active = metric === m.id;
          return (
            <button key={m.id} onClick={() => setMetric(m.id)}
              title={m.label}
              className={cn(
                "flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[10px] font-semibold transition",
                active ? "bg-ink text-bg" : "text-ink-muted hover:text-ink"
              )}>
              <Icon className="w-4 h-4"/>
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Period + city in one row */}
      <div className="flex gap-2 mb-4">
        <div className="flex-1">
          <Select
            value={period}
            onChange={(v) => setPeriod(v as Period)}
            options={[
              { value: "week", label: "This week" },
              { value: "month", label: "This month" },
              { value: "alltime", label: "All time" },
            ]}
          />
        </div>
        {audience === "all" && (
          <input className="input flex-1" placeholder="City filter" value={city}
            onChange={(e) => setCity(e.target.value)}/>
        )}
      </div>

      {/* Header strip showing what's being ranked */}
      <div className="flex items-center gap-2 mb-3 px-1">
        <div className="w-8 h-8 rounded-xl grid place-items-center" style={{ background: `${meta.color}1a`, color: meta.color }}>
          <M className="w-4 h-4"/>
        </div>
        <div>
          <div className="font-semibold text-sm">Total {meta.label.toLowerCase()}</div>
          <div className="text-[11px] text-ink-faint">
            {period === "week" ? "this week" : period === "month" ? "this month" : "all time"} · {audience === "friends" ? "friends only" : "everyone"}
          </div>
        </div>
      </div>

      {needsLogin ? (
        <div className="bg-surface rounded-2xl border border-line p-8 text-center">
          <p className="text-sm text-ink-muted">Log in to see your friends ranks.</p>
        </div>
      ) : !loading && audience === "friends" && users.length <= 1 ? (
        <div className="bg-surface rounded-2xl border border-line p-8 text-center">
          <UsersIcon className="w-7 h-7 mx-auto text-ink-faint mb-2"/>
          <p className="text-sm text-ink-muted mb-1">Your friends ranks are empty.</p>
          <p className="text-xs text-ink-faint mb-4">Follow people to see how you stack up.</p>
          <Link href="/explore" className="btn-amber">Find people to follow</Link>
        </div>
      ) : (
        <>
          {!loading && users.length === 0 && (
            <div className="bg-surface rounded-2xl border border-line shadow-soft p-6 text-center text-sm text-ink-muted">
              No one has logged any {meta.label.toLowerCase()} {period === "alltime" ? "yet" : `this ${period}`}.
            </div>
          )}

          {users.length >= 3 && (
            <Podium top={users.slice(0, 3)} unit={meta.unit} accent={meta.color} meId={meId}/>
          )}

          {users.length > 0 && (
            <div className="bg-surface rounded-2xl border border-line shadow-soft overflow-hidden">
              {users.slice(users.length >= 3 ? 3 : 0).map((u, idx) => {
                const i = idx + (users.length >= 3 ? 3 : 0);
                return (
                  <Link key={u.id} href={`/u/${u.username}`}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 border-b border-line last:border-0 hover:bg-bg",
                      u.id === meId && "bg-amber-light/40"
                    )}>
                    <div className="w-7 text-center text-sm font-bold text-ink-faint">#{i + 1}</div>
                    <Avatar url={u.avatarUrl} name={u.displayName} size="sm"/>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm truncate">
                        {u.displayName}
                        {u.id === meId && <span className="ml-1.5 text-pulse text-[11px]">(you)</span>}
                      </div>
                      <div className="text-xs text-ink-muted truncate">@{u.username}{u.city ? ` · ${u.city}` : ""}</div>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] text-ink-faint">
                        <span>{u.mealCount} {u.mealCount === 1 ? "meal" : "meals"}</span>
                        {u.currentStreak > 0 && <span className="flex items-center gap-0.5"><Flame className="w-3 h-3 text-amber"/>{u.currentStreak}d</span>}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold tabular-nums" style={{ color: meta.color }}>
                        {Math.round(u.score).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-ink-faint uppercase font-semibold">{meta.unit}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Podium({ top, unit, accent, meId }: { top: any[]; unit: string; accent: string; meId: string | null }) {
  const order = [1, 0, 2]; // 2nd, 1st, 3rd visual order
  const heights = ["h-16", "h-24", "h-12"];
  return (
    <div className="grid grid-cols-3 items-end gap-2 mb-3">
      {order.map((idx, displayPos) => {
        const u = top[idx]; if (!u) return <div key={idx}/>;
        const rank = idx + 1;
        const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : "🥉";
        const isWinner = rank === 1;
        const isMe = u.id === meId;
        return (
          <Link key={u.id} href={`/u/${u.username}`}
            className={cn("flex flex-col items-center text-center", displayPos === 1 && "scale-105")}>
            <div className="relative mb-2">
              {isWinner && <Crown className="absolute -top-3 left-1/2 -translate-x-1/2 w-5 h-5 text-amber fill-amber rotate-[-12deg]"/>}
              <Avatar url={u.avatarUrl} name={u.displayName} size={isWinner ? "lg" : "md"}/>
            </div>
            <div className={cn("text-xs font-semibold truncate max-w-full px-1", isMe && "text-pulse")}>
              {u.displayName}{isMe && " (you)"}
            </div>
            <div className="text-[10px] text-ink-muted">@{u.username}</div>
            <div className={cn(
              "w-full mt-2 rounded-t-xl flex flex-col items-center justify-end pb-1.5 pt-2 px-1 text-white",
              heights[displayPos]
            )} style={{ background: isWinner ? accent : "#3A342C" }}>
              <div className="text-base">{medal}</div>
              <div className="font-bold text-xs tabular-nums">{Math.round(u.score).toLocaleString()}</div>
              <div className="text-[8px] uppercase opacity-70 font-semibold">{unit}</div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

function AudienceTab({ id, current, onPick, icon, label }: { id: Audience; current: Audience; onPick: (a: Audience) => void; icon: React.ReactNode; label: string }) {
  const active = id === current;
  return (
    <button onClick={() => onPick(id)}
      className={cn(
        "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-full text-xs font-semibold transition",
        active ? "bg-surface shadow-soft text-ink" : "text-ink-muted hover:text-ink"
      )}>
      {icon} {label}
    </button>
  );
}
