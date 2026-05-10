"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Flame, Loader2, Lock, MapPin, Bookmark, GalleryVerticalEnd, Heart, MessageCircle, Pencil, LogOut } from "lucide-react";
import { cn, timeAgo } from "@/lib/utils";
import { BackButton } from "@/components/BackButton";
import { Avatar } from "@/components/Avatar";
import { NutritionPanel } from "@/components/NutritionPanel";
import { GoalsPanel } from "@/components/GoalsPanel";
import { DailyInsight } from "@/components/DailyInsight";

type Tab = "meals" | "saved";

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("meals");

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/"); router.refresh();
  }

  async function load() {
    const r = await fetch(`/api/users/${username}`);
    setData(await r.json());
  }
  useEffect(() => { load(); }, [username]);

  async function toggleFollow() {
    setBusy(true);
    await fetch(`/api/users/${username}/follow`, { method: "POST" });
    await load();
    setBusy(false);
  }

  if (!data) return <div className="bg-white rounded-2xl border border-line p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto"/></div>;
  if (data.error) {
    return (
      <div>
        <BackButton fallback="/feed"/>
        <div className="bg-white rounded-2xl border border-line p-10 text-center">
          <div className="text-4xl mb-3">🤷</div>
          <p className="font-semibold">User not found</p>
          <p className="text-sm text-ink-muted mt-1">@{username} doesn't exist.</p>
        </div>
      </div>
    );
  }

  const u = data.user;
  const counts: Record<string, number> = data.streakCounts ?? {};
  const days = generate12WeekGrid(counts);

  return (
    <div className="-mx-4 -mt-4">
      {/* Hero banner with overlapping avatar */}
      <div className="relative">
        <div className="h-32 bg-gradient-to-br from-amber via-terra to-amber-light relative overflow-hidden">
          <div aria-hidden className="absolute inset-0 opacity-30 mix-blend-overlay"
            style={{ background: "radial-gradient(ellipse at top right, white, transparent 60%)" }}/>
          <div aria-hidden className="absolute -bottom-10 -left-10 w-40 h-40 rounded-full bg-white/10 blur-2xl"/>
        </div>
        {!data.isMe && (
          <div className="absolute top-3 left-3 z-10">
            <BackButton fallback="/feed"/>
          </div>
        )}
        {data.isMe && (
          <Link href="/settings" className="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur text-xs font-semibold flex items-center gap-1.5 shadow-soft">
            <Pencil className="w-3.5 h-3.5"/> Edit
          </Link>
        )}
      </div>

      <div className="px-4 -mt-12 relative">
        <div className="flex items-end justify-between mb-3">
          <Avatar url={u.avatarUrl} name={u.displayName} size="xl" rounded="2xl" className="ring-4 ring-bg shadow-soft"/>
          {!data.isMe && (
            <button onClick={toggleFollow} disabled={busy}
              className={data.isFollowing ? "btn-ghost text-xs py-2 px-4" : "btn-primary text-xs py-2 px-4"}>
              {data.isFollowing ? "Following" : "Follow"}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <h1 className="font-display text-2xl font-bold flex-1 min-w-0 truncate">{u.displayName}</h1>
          {data.isMe && (
            <button onClick={logout} title="Logout"
              className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-terra px-2.5 py-1.5 rounded-full border border-line hover:border-terra/30 hover:bg-terra-light/40 transition">
              <LogOut className="w-3.5 h-3.5"/> Logout
            </button>
          )}
        </div>
        <div className="text-ink-muted text-sm">@{u.username}</div>

        {(u.city || u.isVeg || (u.dietaryTags?.length ?? 0) > 0) && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {u.city && <span className="pill"><MapPin className="w-3 h-3"/>{u.city}</span>}
            {u.isVeg && <span className="pill-forest">🌱 Vegetarian</span>}
            {u.dietaryTags?.filter((t: string) => t !== "vegetarian").map((t: string) => (
              <span key={t} className="pill">{t.replace(/_/g, " ")}</span>
            ))}
          </div>
        )}

        {u.bio && <p className="text-sm mt-3 text-ink-muted leading-relaxed">{u.bio}</p>}

        {/* Stats */}
        <div className="grid grid-cols-4 gap-2 mt-4 mb-4">
          <Stat v={u.totalMeals} label="meals"/>
          <Stat v={u.currentStreak} label="streak" icon={<Flame className="w-3 h-3 text-amber"/>}/>
          <Stat v={data.followerCount} label="followers" href={`/u/${u.username}/followers`}/>
          <Stat v={data.followingCount} label="following" href={`/u/${u.username}/following`}/>
        </div>
      </div>

      <div className="px-4">
      {/* Daily AI insight — owner only, one Gemini call per user per day. */}
      {data.isMe && <DailyInsight/>}

      {/* The user's plan (goals, weight targets, AI summary) is private — only the owner sees it. */}
      {data.isMe && (
        <GoalsPanel
          username={u.username}
          isMe={data.isMe}
          goals={{
            calories: u.dailyCalories,
            protein: u.dailyProteinG,
            carbs: u.dailyCarbsG,
            fat: u.dailyFatG,
          }}
          meta={{
            goalType: u.goalType,
            weightKg: u.weightKg,
            targetWeightKg: u.targetWeightKg,
            targetTimeWeeks: u.targetTimeWeeks,
            planSummary: u.planSummary,
            planTips: u.planTips ?? [],
            planWarnings: u.planWarnings ?? [],
            goalsSetAt: u.goalsSetAt,
          }}
        />
      )}

      {/* Nutrition consumed */}
      <NutritionPanel username={u.username}/>

      {/* Streak heatmap */}
      <Heatmap weeks={days} longestStreak={u.longestStreak} currentStreak={u.currentStreak}/>

      {/* Tabs (Saved tab visible only on own profile) — sticky */}
      {data.isMe ? (
        <div className="sticky top-14 z-20 -mx-4 px-4 bg-bg pt-2 pb-3">
          <div className="flex gap-1.5 bg-white border border-line rounded-full p-1 shadow-soft">
            <TabBtn active={tab === "meals"} onClick={() => setTab("meals")} icon={<GalleryVerticalEnd className="w-4 h-4"/>}
              label="Meals" count={data.meals.length}/>
            <TabBtn active={tab === "saved"} onClick={() => setTab("saved")} icon={<Bookmark className="w-4 h-4"/>}
              label="Saved" count={(data.saved ?? []).length}/>
          </div>
        </div>
      ) : (
        <h2 className="font-display text-xl font-semibold mb-2 px-1">Meals</h2>
      )}

      {tab === "meals" ? (
        data.meals.length === 0 ? (
          <div className="bg-white rounded-2xl border border-line p-8 text-center text-ink-muted text-sm">
            No meals yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {data.meals.map((m: any) => (
              <Link key={m.id} href={`/meal/${m.id}`}
                className="bg-white rounded-2xl border border-line shadow-soft overflow-hidden hover:shadow-md transition group">
                <div className="relative aspect-square bg-bg overflow-hidden">
                  {m.imageUrl ? (
                    <img src={m.imageUrl} className="w-full h-full object-cover group-hover:scale-105 transition"/>
                  ) : (
                    <div className="w-full h-full bg-amber-light/50 grid place-items-center text-amber px-3 text-center">
                      <span className="font-display font-bold text-sm line-clamp-3">{m.mealName}</span>
                    </div>
                  )}
                  {m.mealType && (
                    <span className="absolute top-2 left-2 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-white/95 text-ink-muted uppercase backdrop-blur">
                      {m.mealType}
                    </span>
                  )}
                  {data.isMe && m.isPublic === false && (
                    <span className="absolute top-2 right-2 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-forest/90 text-white flex items-center gap-1 backdrop-blur">
                      <Lock className="w-2.5 h-2.5"/> Only me
                    </span>
                  )}
                </div>
                <div className="p-2.5 space-y-1.5">
                  <div className="font-semibold text-sm leading-tight line-clamp-2 min-h-[2.5em]">{m.mealName}</div>

                  <div className="grid grid-cols-4 gap-0.5 bg-bg rounded-lg py-1.5 text-center">
                    <MiniMacro v={m.caloriesKcal} l="cal" c="#BA7517"/>
                    <MiniMacro v={`${Math.round(m.proteinG)}g`} l="P" c="#0F6E56"/>
                    <MiniMacro v={`${Math.round(m.carbsG)}g`} l="C" c="#BA7517"/>
                    <MiniMacro v={`${Math.round(m.fatG)}g`} l="F" c="#993C1D"/>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-ink-faint pt-0.5">
                    <span>{timeAgo(m.createdAt)}</span>
                    <span className="flex items-center gap-2">
                      {m.likeCount > 0 && <span className="flex items-center gap-0.5"><Heart className="w-3 h-3"/>{m.likeCount}</span>}
                      {m.commentCount > 0 && <span className="flex items-center gap-0.5"><MessageCircle className="w-3 h-3"/>{m.commentCount}</span>}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )
      ) : (
        (data.saved ?? []).length === 0 ? (
          <div className="bg-white rounded-2xl border border-line p-8 text-center">
            <Bookmark className="w-8 h-8 mx-auto text-ink-faint mb-2"/>
            <p className="text-sm text-ink-muted">Nothing saved yet.</p>
            <p className="text-xs text-ink-faint mt-1">Tap the bookmark icon on any meal in the feed to save it.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {data.saved.map((m: any) => (
              <Link key={m.id} href={`/meal/${m.id}`}
                className="bg-white rounded-2xl border border-line shadow-soft p-3 flex gap-3 hover:shadow-md transition">
                {m.imageUrl ? (
                  <img src={m.imageUrl} className="w-20 h-20 rounded-xl object-cover shrink-0"/>
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-amber-light/50 grid place-items-center shrink-0 text-amber text-[10px] font-bold px-1 text-center">
                    <span className="line-clamp-3">{m.mealName}</span>
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate">{m.mealName}</div>
                  <div className="text-xs text-ink-muted">by @{m.user.username}</div>
                  <div className="flex items-center gap-2 mt-1.5 text-[11px]">
                    <span className="font-bold text-amber">{m.caloriesKcal}</span><span className="text-ink-faint">kcal</span>
                    <span className="text-line">·</span>
                    <span className="font-bold text-forest">{Math.round(m.proteinG)}g</span><span className="text-ink-faint">protein</span>
                  </div>
                </div>
                <Bookmark className="w-4 h-4 text-amber fill-amber shrink-0 self-start"/>
              </Link>
            ))}
          </div>
        )
      )}
      </div>
    </div>
  );
}

function MiniMacro({ v, l, c }: { v: string | number; l: string; c: string }) {
  return (
    <div className="flex flex-col items-center leading-tight">
      <span className="text-[11px] font-bold" style={{ color: c }}>{v}</span>
      <span className="text-[8px] text-ink-faint uppercase font-semibold">{l}</span>
    </div>
  );
}

function TabBtn({ active, onClick, icon, label, count }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; count: number }) {
  return (
    <button onClick={onClick}
      className={cn(
        "flex-1 flex items-center justify-center gap-2 py-2 rounded-full text-sm font-semibold transition",
        active ? "bg-ink text-white" : "text-ink-muted hover:text-ink"
      )}>
      {icon} {label}
      <span className={cn("text-[11px] font-bold px-1.5 rounded-full", active ? "bg-white/15" : "bg-bg")}>{count}</span>
    </button>
  );
}

function Stat({ v, label, icon, highlight, href }: { v: number | string; label: string; icon?: React.ReactNode; highlight?: boolean; href?: string }) {
  const inner = (
    <>
      <div className="font-bold text-base flex items-center justify-center gap-1">{icon}{v}</div>
      <div className="text-[10px] text-ink-faint uppercase font-semibold tracking-wider">{label}</div>
    </>
  );
  const cls = `rounded-2xl py-2.5 text-center border block ${
    highlight ? "bg-amber-light border-amber/20 text-amber" : "bg-white border-line"
  } ${href ? "hover:border-ink/20 hover:shadow-soft transition cursor-pointer" : ""}`;
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  return <div className={cls}>{inner}</div>;
}

type HeatCell = { date: string; count: number; future: boolean };

function generate12WeekGrid(counts: Record<string, number>): HeatCell[][] {
  const weeks: HeatCell[][] = [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayIso = today.toISOString().slice(0, 10);

  // Align grid so the rightmost column ends on today's day-of-week.
  // We'll show 12 columns of 7 days each (Sun → Sat rows), ending on today's column.
  // First, compute the last date of the rightmost column (today). Then walk back 11 more weeks.
  const start = new Date(today);
  // Move to the Sunday of the earliest visible week.
  const todayDow = today.getDay(); // 0 = Sunday
  start.setDate(start.getDate() - todayDow - 11 * 7);

  for (let w = 0; w < 12; w++) {
    const week: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(start);
      date.setDate(start.getDate() + w * 7 + d);
      const iso = date.toISOString().slice(0, 10);
      week.push({
        date: iso,
        count: counts[iso] ?? 0,
        future: iso > todayIso,
      });
    }
    weeks.push(week);
  }
  return weeks;
}

function intensityColor(count: number, max: number): string {
  if (count <= 0) return "rgba(28,28,26,0.05)";
  // 4 buckets like GitHub.
  const ratio = max === 0 ? 0 : count / max;
  if (ratio <= 0.25) return "#FAEEDA";
  if (ratio <= 0.5)  return "#F5C97A";
  if (ratio <= 0.75) return "#D38B23";
  return "#BA7517";
}

function Heatmap({ weeks, longestStreak, currentStreak }: { weeks: HeatCell[][]; longestStreak: number; currentStreak: number }) {
  const maxCount = Math.max(0, ...weeks.flat().map((c) => c.count));
  const totalDays = weeks.flat().filter((c) => c.count > 0 && !c.future).length;

  // Pre-compute column → month label.
  // A month label is shown above the first column whose first day-of-month falls inside.
  const monthLabels: { col: number; label: string }[] = [];
  let lastMonth = -1;
  weeks.forEach((week, col) => {
    const first = new Date(week[0].date);
    if (first.getMonth() !== lastMonth) {
      monthLabels.push({ col, label: first.toLocaleString("en", { month: "short" }) });
      lastMonth = first.getMonth();
    }
  });

  return (
    <div className="bg-white rounded-2xl border border-line shadow-soft p-4 mb-4 overflow-hidden">
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="font-semibold text-sm flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-amber"/> Streak
          </div>
          <div className="text-xs text-ink-muted mt-0.5">
            {currentStreak > 0 ? <><span className="font-semibold text-amber">{currentStreak} day{currentStreak === 1 ? "" : "s"}</span> active</> : "Not active right now"}
            {" · "}
            {totalDays} active day{totalDays === 1 ? "" : "s"} in 12 weeks · longest {longestStreak}
          </div>
        </div>
      </div>

      {/* Month labels above the grid */}
      <div className="flex gap-[3px] pl-7 mb-1 text-[9px] text-ink-faint uppercase font-semibold tracking-wider">
        {weeks.map((_, col) => {
          const label = monthLabels.find((m) => m.col === col)?.label;
          return (
            <div key={col} className="flex-1 min-w-0 truncate">{label}</div>
          );
        })}
      </div>

      {/* Day labels + cells grid */}
      <div className="flex gap-2">
        {/* Day-of-week column (only show Mon, Wed, Fri to save space) */}
        <div className="flex flex-col justify-between text-[9px] text-ink-faint uppercase font-semibold tracking-wider py-[2px] pr-1 w-5 shrink-0">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
            <span key={i} className={i % 2 === 0 ? "opacity-0" : ""}>{d}</span>
          ))}
        </div>

        {/* Cells */}
        <div className="flex-1 flex gap-[3px]">
          {weeks.map((week, col) => (
            <div key={col} className="flex-1 flex flex-col gap-[3px]">
              {week.map((c) => {
                const isToday = c.date === new Date().toISOString().slice(0, 10);
                const cellTitle = c.future
                  ? c.date
                  : c.count > 0
                  ? `${c.date} · ${c.count} ${c.count === 1 ? "meal" : "meals"}`
                  : `${c.date} · no meals`;
                return (
                  <div
                    key={c.date}
                    title={cellTitle}
                    className={cn(
                      "aspect-square rounded-[3px] transition hover:ring-2 hover:ring-amber/40",
                      isToday && "ring-1 ring-ink/20",
                    )}
                    style={{
                      background: c.future ? "transparent" : intensityColor(c.count, Math.max(1, maxCount)),
                      border: c.future ? "1px dashed rgba(28,28,26,0.08)" : "none",
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-2 mt-3 text-[10px] text-ink-faint">
        <span>Less</span>
        {[0, 0.25, 0.5, 0.75, 1].map((r, i) => (
          <span key={i} className="w-3 h-3 rounded-[3px]" style={{ background: r === 0 ? "rgba(28,28,26,0.05)" : intensityColor(Math.ceil(r * Math.max(1, maxCount)), Math.max(1, maxCount)) }}/>
        ))}
        <span>More</span>
        {maxCount > 0 && <span className="ml-auto">peak: {maxCount} {maxCount === 1 ? "meal" : "meals"}/day</span>}
      </div>
    </div>
  );
}
