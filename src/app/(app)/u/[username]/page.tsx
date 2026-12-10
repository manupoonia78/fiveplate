"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Flame, Loader2, Lock, MapPin, Bookmark, GalleryVerticalEnd, Heart, MessageCircle, Pencil, LogOut, Coffee } from "lucide-react";
import { cn, timeAgo } from "@/lib/utils";
import { BackButton } from "@/components/BackButton";
import { Avatar } from "@/components/Avatar";
import { NutritionPanel } from "@/components/NutritionPanel";
import { GoalsPanel } from "@/components/GoalsPanel";

type Tab = "meals" | "brews" | "saved";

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

  if (!data) return <div className="bg-surface rounded-2xl border border-line p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto"/></div>;
  if (data.error) {
    return (
      <div>
        <BackButton fallback="/feed"/>
        <div className="bg-surface rounded-2xl border border-line p-10 text-center">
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
      {/* Identity console — banner, avatar, name and stats as one composition */}
      <div className="relative">
        <div className="h-44 relative overflow-hidden bg-[#0B0F12]">
          <div aria-hidden className="absolute -top-16 left-1/4 w-72 h-72 rounded-full opacity-30 blur-3xl"
            style={{ background: "radial-gradient(circle, #34D399, transparent 70%)" }}/>
          <div aria-hidden className="absolute -bottom-20 right-0 w-64 h-64 rounded-full opacity-25 blur-3xl"
            style={{ background: "radial-gradient(circle, #22D3EE, transparent 70%)" }}/>
          <svg viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden
            className="absolute bottom-8 left-0 w-full h-10 opacity-25">
            <path d="M0 30 H120 L134 30 L142 10 L150 48 L158 24 L166 30 H260 L274 30 L282 12 L290 46 L298 25 L306 30 H400"
              fill="none" stroke="#34D399" strokeWidth="1.5"/>
          </svg>
          {/* Live-model readout ties the profile to the narrative */}
          <div className="absolute bottom-3 right-4 flex items-center gap-2">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60"/>
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400"/>
            </span>
            <span className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-white/50">
              Live model · {u.totalMeals} data points
            </span>
          </div>
        </div>
        {!data.isMe && (
          <div className="absolute top-3 left-3 z-10">
            <BackButton fallback="/feed"/>
          </div>
        )}
        {data.isMe && (
          <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
            <Link href="/settings" className="px-3 py-1.5 rounded-full bg-white/95 text-[#0B0F12] backdrop-blur text-xs font-semibold flex items-center gap-1.5 shadow-soft">
              <Pencil className="w-3.5 h-3.5"/> Edit
            </Link>
            <button onClick={logout} title="Logout"
              className="px-3 py-1.5 rounded-full bg-white/10 text-white/80 backdrop-blur text-xs font-semibold flex items-center gap-1.5 transition hover:bg-terra/80 hover:text-white">
              <LogOut className="w-3.5 h-3.5"/>
            </button>
          </div>
        )}
      </div>

      <div className="px-4 -mt-14 relative">
        <div className="flex items-end justify-between mb-3">
          <Avatar url={u.avatarUrl} name={u.displayName} size="xl" rounded="2xl" className="ring-4 ring-bg shadow-pop"/>
          {!data.isMe && (
            <button onClick={toggleFollow} disabled={busy}
              className={data.isFollowing ? "btn-ghost text-xs py-2 px-4" : "btn-pulse text-xs py-2 px-4"}>
              {data.isFollowing ? "Following" : "Follow"}
            </button>
          )}
        </div>

        <h1 className="font-display text-2xl font-bold min-w-0 truncate">{u.displayName}</h1>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
          <span className="text-ink-muted text-sm">@{u.username}</span>
          {u.city && <span className="pill"><MapPin className="w-3 h-3"/>{u.city}</span>}
          {u.isVeg && <span className="pill-forest">🌱 Vegetarian</span>}
          {u.dietaryTags?.filter((t: string) => t !== "vegetarian").map((t: string) => (
            <span key={t} className="pill">{t.replace(/_/g, " ")}</span>
          ))}
        </div>

        {u.bio && <p className="text-sm mt-3 text-ink-muted leading-relaxed">{u.bio}</p>}

        {/* Console stats strip */}
        <div className="card grid grid-cols-4 divide-x divide-line overflow-hidden mt-4 mb-4">
          <Stat v={u.totalMeals} label="meals" tone="text-pulse"/>
          <Stat v={u.currentStreak} label="streak" tone="text-amber" icon={<Flame className="w-3.5 h-3.5 text-amber"/>}/>
          <Stat v={data.followerCount} label="followers" href={`/u/${u.username}/followers`}/>
          <Stat v={data.followingCount} label="following" href={`/u/${u.username}/following`}/>
        </div>
      </div>

      <div className="px-4">
      {/* Daily AI insight lives on the Body tab now. */}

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
      <NutritionPanel username={u.username} isMe={data.isMe}/>

      {/* Streak heatmap */}
      <Heatmap weeks={days} longestStreak={u.longestStreak} currentStreak={u.currentStreak}/>

      {/* Tabs (Saved tab visible only on own profile) — sticky */}
      {data.isMe ? (
        <div className="sticky top-14 z-20 -mx-4 px-4 bg-bg pt-2 pb-3">
          <div className="flex gap-1.5 bg-surface border border-line rounded-full p-1 shadow-soft">
            <TabBtn active={tab === "meals"} onClick={() => setTab("meals")} icon={<GalleryVerticalEnd className="w-4 h-4"/>}
              label="Meals" count={data.meals.length}/>
            <TabBtn active={tab === "brews"} onClick={() => setTab("brews")} icon={<Coffee className="w-4 h-4"/>}
              label="Brews" count={(data.coffees ?? []).length}/>
            <TabBtn active={tab === "saved"} onClick={() => setTab("saved")} icon={<Bookmark className="w-4 h-4"/>}
              label="Saved" count={(data.saved ?? []).length}/>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 mb-2 px-1">
          <button onClick={() => setTab("meals")}
            className={cn("font-display text-xl font-semibold transition",
              tab === "meals" ? "text-ink" : "text-ink-faint hover:text-ink-muted")}>
            Meals
          </button>
          <span className="text-ink-faint">·</span>
          <button onClick={() => setTab("brews")}
            className={cn("font-display text-xl font-semibold transition",
              tab === "brews" ? "text-ink" : "text-ink-faint hover:text-ink-muted")}>
            Brews
          </button>
        </div>
      )}

      {tab === "brews" ? (
        <BrewsSection coffees={data.coffees ?? []} isMe={data.isMe} username={u.username}/>
      ) : tab === "meals" ? (
        data.meals.length === 0 ? (
          <div className="bg-surface rounded-2xl border border-line p-8 text-center text-ink-muted text-sm">
            No meals yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {data.meals.map((m: any) => (
              <Link key={m.id} href={`/meal/${m.id}`}
                className="bg-surface rounded-2xl border border-line shadow-soft overflow-hidden hover:shadow-md transition group">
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
                    <MiniMacro v={m.caloriesKcal} l="cal" c="rgb(var(--amber))"/>
                    <MiniMacro v={`${Math.round(m.proteinG)}g`} l="P" c="rgb(var(--forest))"/>
                    <MiniMacro v={`${Math.round(m.carbsG)}g`} l="C" c="rgb(var(--terra))"/>
                    <MiniMacro v={`${Math.round(m.fatG)}g`} l="F" c="rgb(var(--plum))"/>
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
          <div className="bg-surface rounded-2xl border border-line p-8 text-center">
            <Bookmark className="w-8 h-8 mx-auto text-ink-faint mb-2"/>
            <p className="text-sm text-ink-muted">Nothing saved yet.</p>
            <p className="text-xs text-ink-faint mt-1">Tap the bookmark icon on any meal in the feed to save it.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {data.saved.map((m: any) => (
              <Link key={m.id} href={`/meal/${m.id}`}
                className="bg-surface rounded-2xl border border-line shadow-soft p-3 flex gap-3 hover:shadow-md transition">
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
        active ? "bg-ink text-bg" : "text-ink-muted hover:text-ink"
      )}>
      {icon} {label}
      <span className={cn("text-[11px] font-bold px-1.5 rounded-full", active ? "bg-white/15" : "bg-bg")}>{count}</span>
    </button>
  );
}

// ──────────────────────────── Brews section ───────────────────────────

type CoffeeRow = {
  id: string;
  imageUrl: string | null;
  stickerUrl: string | null;
  mealName: string;
  caffeineMg: number | null;
  servingMl: number | null;
  sizeLabel: string | null;
  brewMethod: string | null;
  milkType: string | null;
  caloriesKcal: number;
  createdAt: string;
  isPublic: boolean;
};

function BrewsSection({ coffees, isMe, username }: { coffees: CoffeeRow[]; isMe: boolean; username: string }) {
  if (coffees.length === 0) {
    return (
      <div className="bg-surface rounded-2xl border border-line p-8 text-center">
        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-amber to-terra grid place-items-center mx-auto mb-3">
          <Coffee className="w-6 h-6 text-white"/>
        </div>
        <p className="font-display font-semibold">{isMe ? "No brews yet" : `@${username} drinks in secret`}</p>
        <p className="text-xs text-ink-faint mt-1 max-w-xs mx-auto">
          {isMe
            ? <>Log your first coffee from <a className="text-pulse font-semibold hover:underline" href="/log/coffee">the brew flow</a>. Caffeine, serving, brew method — all there.</>
            : "Either they don't drink coffee or they're hiding something."}
        </p>
      </div>
    );
  }

  // Group by day for the timeline below the collage.
  const byDay = new Map<string, CoffeeRow[]>();
  for (const c of coffees) {
    const d = new Date(c.createdAt);
    const key = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, "0")}-${d.getDate().toString().padStart(2, "0")}`;
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key)!.push(c);
  }
  const sortedDays = Array.from(byDay.keys()).sort((a, b) => b.localeCompare(a));

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${(today.getMonth() + 1).toString().padStart(2, "0")}-${today.getDate().toString().padStart(2, "0")}`;
  const todayCoffees = byDay.get(todayKey) ?? [];
  const todayMg = todayCoffees.reduce((s, c) => s + (c.caffeineMg ?? 0), 0);
  const todayPct = Math.min(1, todayMg / 400);

  return (
    <div className="space-y-5">
      {/* Sticker collage — Cafeor-inspired pile of overlapping cutouts */}
      <StickerCollage coffees={coffees.slice(0, 12)}/>

      {/* Today caffeine card */}
      <div className="rounded-2xl p-5 text-white relative overflow-hidden"
        style={{ background: "linear-gradient(135deg, #2A1A12, #4A2A18)" }}>
        <div className="flex items-center gap-4">
          <div className="relative w-20 h-20 shrink-0">
            <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
              <circle cx="40" cy="40" r="34" stroke="rgba(255,255,255,0.10)" strokeWidth="6" fill="none"/>
              <circle cx="40" cy="40" r="34" stroke="url(#brewGrad)" strokeWidth="6" fill="none"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 34}
                strokeDashoffset={2 * Math.PI * 34 * (1 - todayPct)}
              />
              <defs>
                <linearGradient id="brewGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#EFB582"/>
                  <stop offset="100%" stopColor="#A5683B"/>
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 grid place-items-center">
              <div className="font-display font-extrabold text-2xl leading-none">{todayMg}</div>
              <div className="absolute bottom-3 text-[9px] tracking-widest text-amber-light font-bold">mg</div>
            </div>
          </div>
          <div>
            <div className="text-[10px] tracking-[0.2em] text-amber-light font-extrabold">TODAY'S CAFFEINE</div>
            <div className="font-display font-bold text-lg mt-0.5">
              {todayCoffees.length === 0
                ? "Nothing yet — bold choice"
                : `${todayCoffees.length} brew${todayCoffees.length === 1 ? "" : "s"} so far`}
            </div>
            <div className="text-xs text-white/65 mt-0.5">{caffeineBlurb(todayMg)}</div>
          </div>
        </div>
      </div>

      {/* Per-day timeline */}
      {sortedDays.map((day) => {
        const list = byDay.get(day)!;
        const sum = list.reduce((s, c) => s + (c.caffeineMg ?? 0), 0);
        return (
          <div key={day}>
            <DayHeading dayKey={day} count={list.length} totalMg={sum}/>
            <div className="space-y-2 mt-2">
              {list.map((c) => <BrewRow key={c.id} coffee={c}/>)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StickerCollage({ coffees }: { coffees: CoffeeRow[] }) {
  // Layout: 3 columns × 2 rows, deterministic jitter per index so the
  // pile looks intentional rather than chaotic, with rotation tilt and
  // slight scale variance for that hand-stuck-on-the-fridge feel.
  if (coffees.length === 0) return null;
  return (
    <div className="relative rounded-2xl bg-gradient-to-br from-amber-light/40 to-amber-light/5 px-2 py-6 overflow-hidden"
      style={{ minHeight: 200 }}>
      <div className="grid grid-cols-3 gap-x-2 gap-y-4 relative">
        {coffees.map((c, i) => {
          const r = pseudoRand(i);
          const angle = (r - 0.5) * 24; // ±12°
          const scale = 0.88 + pseudoRand(i + 31) * 0.2;
          const tx = (pseudoRand(i + 17) - 0.5) * 14;
          const ty = (pseudoRand(i + 7)  - 0.5) * 10;
          const url = c.stickerUrl ?? c.imageUrl;
          return (
            <Link key={c.id} href={`/meal/${c.id}`}
              className="relative aspect-square grid place-items-center transition-transform hover:scale-105"
              style={{ transform: `translate(${tx}px, ${ty}px) rotate(${angle}deg) scale(${scale})` }}>
              {url ? (
                c.stickerUrl ? (
                  <img src={url} className="max-w-full max-h-full object-contain drop-shadow-[0_8px_12px_rgba(0,0,0,0.35)]"/>
                ) : (
                  <img src={url} className="w-20 h-20 rounded-full object-cover ring-4 ring-white shadow-md"/>
                )
              ) : (
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-amber to-terra grid place-items-center text-white text-xs font-bold ring-4 ring-white shadow-md">
                  <Coffee className="w-7 h-7"/>
                </div>
              )}
              {/* Caffeine micro-badge */}
              {c.caffeineMg != null && (
                <span className="absolute -bottom-1 -right-1 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full text-white shadow-sm"
                  style={{ background: "linear-gradient(135deg, #EFB582, #A5683B)" }}>
                  {c.caffeineMg}mg
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function DayHeading({ dayKey, count, totalMg }: { dayKey: string; count: number; totalMg: number }) {
  const [y, m, d] = dayKey.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const yest = new Date(today); yest.setDate(today.getDate() - 1);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const label = date.getTime() === today.getTime() ? "Today"
    : date.getTime() === yest.getTime() ? "Yesterday"
    : `${months[date.getMonth()]} ${date.getDate()}`;
  return (
    <div className="flex items-center gap-2 px-1">
      <span className="font-display font-bold text-base">{label}</span>
      <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full"
        style={{ background: "rgba(239,181,130,0.18)", color: "#A5683B" }}>
        {totalMg}mg
      </span>
      <span className="ml-auto text-xs text-ink-faint">{count} brew{count === 1 ? "" : "s"}</span>
    </div>
  );
}

function BrewRow({ coffee }: { coffee: CoffeeRow }) {
  const t = new Date(coffee.createdAt);
  const hh = t.getHours().toString().padStart(2, "0");
  const mm = t.getMinutes().toString().padStart(2, "0");
  const meta = [
    `${hh}:${mm}`,
    coffee.brewMethod ? prettyEnum(coffee.brewMethod) : null,
    coffee.milkType && coffee.milkType !== "NONE" ? `${prettyEnum(coffee.milkType).toLowerCase()} milk` : null,
    coffee.servingMl ? `${coffee.servingMl}ml` : null,
  ].filter(Boolean).join(" · ");
  const url = coffee.stickerUrl ?? coffee.imageUrl;
  return (
    <Link href={`/meal/${coffee.id}`}
      className="flex items-center gap-3 bg-surface border border-line rounded-2xl p-3 shadow-soft hover:shadow-md transition">
      <div className="w-12 h-12 rounded-full grid place-items-center shrink-0 overflow-hidden"
        style={{ background: "rgba(239,181,130,0.16)" }}>
        {url ? (
          <img src={url} className={cn("w-full h-full", coffee.stickerUrl ? "object-contain" : "object-cover")}/>
        ) : (
          <Coffee className="w-5 h-5 text-amber"/>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-display font-bold text-sm truncate">{coffee.mealName}</div>
        <div className="text-xs text-ink-faint truncate">{meta}</div>
      </div>
      <div className="text-right shrink-0">
        <div className="font-display font-extrabold text-xl leading-none" style={{ color: "#A5683B" }}>
          {coffee.caffeineMg ?? 0}
        </div>
        <div className="text-[9px] tracking-widest font-bold" style={{ color: "#EFB582" }}>mg</div>
      </div>
    </Link>
  );
}

function caffeineBlurb(mg: number): string {
  if (mg === 0) return "Plot twist: you haven't had coffee yet.";
  if (mg < 100) return "Cute. Barely a sip.";
  if (mg < 200) return "Mid-morning energy.";
  if (mg < 300) return "You're powering through.";
  if (mg < 400) return "Maximum hustle mode.";
  return "Slow down, you're vibrating.";
}

function prettyEnum(s: string): string {
  return s.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function pseudoRand(seed: number): number {
  // Deterministic 0..1 — keeps the collage layout stable across renders.
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function Stat({ v, label, icon, tone, href }: { v: number | string; label: string; icon?: React.ReactNode; tone?: string; href?: string }) {
  const inner = (
    <>
      <div className={cn("tnum font-display font-bold text-lg flex items-center justify-center gap-1", tone)}>{icon}{v}</div>
      <div className="font-mono text-[9px] text-ink-faint uppercase tracking-[0.14em]">{label}</div>
    </>
  );
  const cls = `py-3 text-center block ${href ? "hover:bg-elevated/60 transition cursor-pointer" : ""}`;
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
  if (count <= 0) return "rgb(var(--ink) / 0.06)";
  // 4 buckets like GitHub, on the pulse channel — an unbroken data stream
  // is literally the brand.
  const ratio = max === 0 ? 0 : count / max;
  if (ratio <= 0.25) return "rgb(var(--pulse) / 0.25)";
  if (ratio <= 0.5)  return "rgb(var(--pulse) / 0.45)";
  if (ratio <= 0.75) return "rgb(var(--pulse) / 0.7)";
  return "rgb(var(--pulse))";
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
    <div className="bg-surface rounded-2xl border border-line shadow-soft p-4 mb-4 overflow-hidden">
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
                      "aspect-square rounded-[3px] transition hover:ring-2 hover:ring-pulse/40",
                      isToday && "ring-1 ring-ink/20",
                    )}
                    style={{
                      background: c.future ? "transparent" : intensityColor(c.count, Math.max(1, maxCount)),
                      border: c.future ? "1px dashed rgb(var(--ink) / 0.1)" : "none",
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
          <span key={i} className="w-3 h-3 rounded-[3px]" style={{ background: r === 0 ? "rgb(var(--ink) / 0.06)" : intensityColor(Math.ceil(r * Math.max(1, maxCount)), Math.max(1, maxCount)) }}/>
        ))}
        <span>More</span>
        {maxCount > 0 && <span className="ml-auto">peak: {maxCount} {maxCount === 1 ? "meal" : "meals"}/day</span>}
      </div>
    </div>
  );
}
