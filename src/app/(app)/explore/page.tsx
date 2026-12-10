"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, TrendingUp, MapPin, Medal, Trophy, Users, Loader2, Flame, X } from "lucide-react";
import { Avatar } from "@/components/Avatar";

type Dish = { name: string; cuisine: string | null; logCount: number; avgCal: number; avgProtein: number; avgCarbs: number; avgFat: number; sampleImage: string };
type Place = { location: string; logCount: number; userCount?: number; sampleImage?: string; sampleDish?: string };
type Person = { id: string; username: string; displayName: string; avatarUrl: string | null; city: string | null; bio: string | null; currentStreak: number; totalMeals: number };
type Cuisine = { name: string; count: number };

export default function ExplorePage() {
  const [data, setData] = useState<{ dishes: Dish[]; places: Place[]; people: Person[]; cuisines: Cuisine[] } | null>(null);
  const [loading, setLoading] = useState(true);

  // Search state
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<{ dishes: any[]; places: any[]; people: any[] } | null>(null);
  const [following, setFollowing] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch("/api/explore").then((r) => r.json()).then((d) => setData(d)).finally(() => setLoading(false));
  }, []);

  // Debounced search.
  useEffect(() => {
    if (q.trim().length < 2) { setSearchResults(null); return; }
    setSearching(true);
    const t = setTimeout(async () => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const d = await res.json();
      setSearchResults({ dishes: d.dishes, places: d.places, people: d.people });
      setFollowing((f) => {
        const next = { ...f };
        for (const p of d.people || []) {
          if (p.isFollowing && next[p.username] === undefined) next[p.username] = true;
        }
        return next;
      });
      setSearching(false);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  async function toggleFollow(username: string) {
    setFollowing((f) => ({ ...f, [username]: !f[username] }));
    const res = await fetch(`/api/users/${username}/follow`, { method: "POST" });
    if (!res.ok) {
      setFollowing((f) => ({ ...f, [username]: !f[username] }));
    }
  }

  const isSearching = q.trim().length >= 2;

  return (
    <div>
      <h1 className="font-display text-3xl font-bold mb-1">Explore</h1>
      <p className="text-sm text-ink-muted mb-4">Find dishes worth trying, people worth following, places worth eating at.</p>

      {/* Search */}
      <div className="relative mb-5">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-faint pointer-events-none"/>
        <input
          className="input pl-9 pr-9"
          placeholder="Search dishes, people, places…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {q && (
          <button onClick={() => setQ("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink">
            <X className="w-4 h-4"/>
          </button>
        )}
      </div>

      {isSearching ? (
        <SearchResults
          loading={searching}
          q={q}
          results={searchResults}
          following={following}
          toggleFollow={toggleFollow}
        />
      ) : (
        <BrowseSections data={data} loading={loading} following={following} toggleFollow={toggleFollow}/>
      )}
    </div>
  );
}

function BrowseSections({
  data, loading, following, toggleFollow,
}: {
  data: any; loading: boolean;
  following: Record<string, boolean>;
  toggleFollow: (u: string) => void;
}) {
  if (loading) return <div className="py-10 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-ink-faint"/></div>;
  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Compete moved out of the tab bar when the Body console arrived —
          this is its home now. */}
      <div className="grid grid-cols-2 gap-3">
        <Link href="/competitions"
          className="card-interactive relative overflow-hidden p-4">
          <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-pulse/15 blur-2xl"/>
          <Trophy className="w-5 h-5 text-pulse"/>
          <div className="font-display font-semibold text-sm mt-2">Competitions</div>
          <div className="text-[11px] text-ink-muted mt-0.5">Challenge friends or your city</div>
        </Link>
        <Link href="/leaderboard"
          className="card-interactive relative overflow-hidden p-4">
          <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-amber/15 blur-2xl"/>
          <Medal className="w-5 h-5 text-amber"/>
          <div className="font-display font-semibold text-sm mt-2">Leaderboards</div>
          <div className="text-[11px] text-ink-muted mt-0.5">This week&apos;s rankings</div>
        </Link>
      </div>

      {/* Trending dishes — featured hero + grid */}
      <Section icon={<TrendingUp className="w-4 h-4"/>} title="Trending dishes" hint="Most-logged in the last 14 days">
        {data.dishes.length === 0 ? <Empty msg="No trending dishes yet."/> : (
          <>
            {/* Featured first dish */}
            <FeaturedDish dish={data.dishes[0]}/>
            {/* Rest in 2-col grid */}
            {data.dishes.length > 1 && (
              <div className="grid grid-cols-2 gap-3 mt-3">
                {data.dishes.slice(1).map((d: Dish) => (
                  <Link key={d.name} href={`/explore/dish/${encodeURIComponent(d.name)}`}
                    className="bg-surface rounded-2xl border border-line shadow-soft overflow-hidden group hover:shadow-md transition">
                    <div className="relative aspect-square bg-bg overflow-hidden">
                      <img src={d.sampleImage} className="w-full h-full object-cover group-hover:scale-105 transition"/>
                      <span className="absolute top-2 left-2 pill-dark backdrop-blur-sm">
                        <TrendingUp className="w-3 h-3"/> {d.logCount}
                      </span>
                    </div>
                    <div className="p-2.5">
                      <div className="font-semibold text-sm leading-tight line-clamp-2 min-h-[2.5em]">{d.name}</div>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-ink-faint">
                        {d.cuisine && <span>{d.cuisine}</span>}
                      </div>
                      <div className="grid grid-cols-4 gap-0.5 bg-bg rounded-lg py-1 mt-1.5 text-center">
                        <Mini v={d.avgCal} l="cal" c="rgb(var(--amber))"/>
                        <Mini v={`${d.avgProtein}g`} l="P" c="rgb(var(--forest))"/>
                        <Mini v={`${d.avgCarbs}g`} l="C" c="rgb(var(--terra))"/>
                        <Mini v={`${d.avgFat}g`} l="F" c="rgb(var(--plum))"/>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </Section>

      {/* Popular places */}
      <Section icon={<MapPin className="w-4 h-4"/>} title="Popular places" hint="Where the community is eating">
        {data.places.length === 0 ? <Empty msg="No tagged locations yet. Add a location next time you log a meal."/> : (
          <div className="space-y-2.5">
            {data.places.map((p: Place) => (
              <Link key={p.location} href={`/explore/place/${encodeURIComponent(p.location)}`}
                className="bg-surface rounded-2xl border border-line shadow-soft p-3 flex gap-3 hover:shadow-md transition">
                {p.sampleImage && (
                  <img src={p.sampleImage} className="w-16 h-16 rounded-xl object-cover shrink-0"/>
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-pulse"/> {p.location}
                  </div>
                  {p.sampleDish && <div className="text-xs text-ink-muted truncate">Recently: {p.sampleDish}</div>}
                  <div className="flex items-center gap-3 mt-1 text-[11px] text-ink-faint">
                    <span>{p.logCount} {p.logCount === 1 ? "log" : "logs"}</span>
                    {p.userCount !== undefined && <span>{p.userCount} {p.userCount === 1 ? "person" : "people"}</span>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Section>

      {/* People to follow */}
      <Section icon={<Users className="w-4 h-4"/>} title="People to follow" hint="Active eaters worth a tap">
        {data.people.length === 0 ? <Empty msg="You're already following everyone interesting!"/> : (
          <div className="space-y-2">
            {data.people.map((u: Person) => (
              <div key={u.id} className="bg-surface rounded-2xl border border-line shadow-soft p-3 flex items-center gap-3">
                <Link href={`/u/${u.username}`}><Avatar url={u.avatarUrl} name={u.displayName} size="md"/></Link>
                <Link href={`/u/${u.username}`} className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate">{u.displayName}</div>
                  <div className="text-xs text-ink-muted truncate">@{u.username}{u.city ? ` · ${u.city}` : ""}</div>
                  <div className="flex items-center gap-2.5 mt-0.5 text-[11px] text-ink-faint">
                    {u.currentStreak > 0 && <span className="flex items-center gap-0.5"><Flame className="w-3 h-3 text-amber"/>{u.currentStreak}d</span>}
                    <span>{u.totalMeals} meals</span>
                  </div>
                </Link>
                <button onClick={() => toggleFollow(u.username)}
                  className={following[u.username] ? "btn-ghost text-xs py-1.5 px-3" : "btn-primary text-xs py-1.5 px-3"}>
                  {following[u.username] ? "Following" : "Follow"}
                </button>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

function SearchResults({
  loading, q, results, following, toggleFollow,
}: {
  loading: boolean; q: string;
  results: { dishes: any[]; places: any[]; people: any[] } | null;
  following: Record<string, boolean>;
  toggleFollow: (u: string) => void;
}) {
  if (loading && !results) return <div className="py-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-ink-faint"/></div>;
  if (!results) return null;

  const empty = results.dishes.length === 0 && results.places.length === 0 && results.people.length === 0;
  if (empty) {
    return (
      <div className="py-10 text-center bg-surface rounded-2xl border border-line">
        <div className="text-4xl mb-2">🔍</div>
        <p className="text-sm text-ink-muted">No matches for "<span className="text-ink font-semibold">{q}</span>".</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {results.dishes.length > 0 && (
        <Section icon={<TrendingUp className="w-4 h-4"/>} title={`Dishes (${results.dishes.length})`}>
          <div className="grid grid-cols-2 gap-3">
            {results.dishes.map((d) => (
              <Link key={d.name} href={`/explore/dish/${encodeURIComponent(d.name)}`}
                className="bg-surface rounded-2xl border border-line shadow-soft overflow-hidden hover:shadow-md transition">
                <div className="aspect-square bg-bg"><img src={d.sampleImage} className="w-full h-full object-cover"/></div>
                <div className="p-2.5">
                  <div className="font-semibold text-sm line-clamp-2">{d.name}</div>
                  <div className="text-[11px] text-ink-faint">{d.logCount} logs{d.cuisine ? ` · ${d.cuisine}` : ""}</div>
                </div>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {results.people.length > 0 && (
        <Section icon={<Users className="w-4 h-4"/>} title={`People (${results.people.length})`}>
          <div className="space-y-2">
            {results.people.map((u: Person) => (
              <div key={u.id} className="bg-surface rounded-2xl border border-line shadow-soft p-3 flex items-center gap-3">
                <Link href={`/u/${u.username}`}><Avatar url={u.avatarUrl} name={u.displayName} size="md"/></Link>
                <Link href={`/u/${u.username}`} className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate">{u.displayName}</div>
                  <div className="text-xs text-ink-muted truncate">@{u.username}{u.city ? ` · ${u.city}` : ""}</div>
                </Link>
                <button onClick={() => toggleFollow(u.username)}
                  className={following[u.username] ? "btn-ghost text-xs py-1.5 px-3" : "btn-primary text-xs py-1.5 px-3"}>
                  {following[u.username] ? "Following" : "Follow"}
                </button>
              </div>
            ))}
          </div>
        </Section>
      )}

      {results.places.length > 0 && (
        <Section icon={<MapPin className="w-4 h-4"/>} title={`Places (${results.places.length})`}>
          <div className="flex flex-wrap gap-2">
            {results.places.map((p) => (
              <Link key={p.location} href={`/explore/place/${encodeURIComponent(p.location)}`}
                className="pill-pulse text-xs hover:bg-pulse hover:text-white transition">
                <MapPin className="w-3 h-3"/> {p.location} · <span className="font-bold">{p.logCount}</span>
              </Link>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

function Section({ icon, title, hint, children }: { icon: React.ReactNode; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="flex items-baseline justify-between mb-2.5 px-1">
        <h2 className="font-display text-xl font-semibold flex items-center gap-2">
          <span className="text-pulse">{icon}</span>
          {title}
        </h2>
        {hint && <span className="text-[11px] text-ink-faint hidden sm:block">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function FeaturedDish({ dish }: { dish: Dish }) {
  return (
    <Link href={`/explore/dish/${encodeURIComponent(dish.name)}`}
      className="block relative bg-ink rounded-2xl overflow-hidden shadow-soft group active:scale-[0.99] transition">
      <div className="aspect-[16/10] relative overflow-hidden">
        <img src={dish.sampleImage} className="w-full h-full object-cover group-hover:scale-105 transition"/>
        <div className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/40 to-transparent"/>
      </div>
      <div className="absolute top-3 left-3 flex items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-pulse text-white">
          🔥 #1 trending
        </span>
      </div>
      <div className="absolute inset-x-0 bottom-0 p-4 text-white">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-2xl font-bold leading-tight line-clamp-2">{dish.name}</h3>
            <div className="flex items-center gap-2 mt-1 text-xs text-white/80">
              {dish.cuisine && <span>{dish.cuisine}</span>}
              <span>·</span>
              <span><TrendingUp className="w-3 h-3 inline"/> {dish.logCount} logs</span>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-0.5 bg-white/10 backdrop-blur rounded-xl py-1.5 px-1 text-center min-w-[180px]">
            <FeaturedMini v={dish.avgCal} l="cal"/>
            <FeaturedMini v={`${dish.avgProtein}g`} l="P"/>
            <FeaturedMini v={`${dish.avgCarbs}g`} l="C"/>
            <FeaturedMini v={`${dish.avgFat}g`} l="F"/>
          </div>
        </div>
      </div>
    </Link>
  );
}

function FeaturedMini({ v, l }: { v: string | number; l: string }) {
  return (
    <div className="flex flex-col items-center leading-tight px-1">
      <span className="text-xs font-bold text-white">{v}</span>
      <span className="text-[8px] uppercase font-semibold text-white/60">{l}</span>
    </div>
  );
}

function Mini({ v, l, c }: { v: string | number; l: string; c: string }) {
  return (
    <div className="flex flex-col items-center leading-tight">
      <span className="text-[11px] font-bold" style={{ color: c }}>{v}</span>
      <span className="text-[8px] text-ink-faint uppercase font-semibold">{l}</span>
    </div>
  );
}

function Empty({ msg }: { msg: string }) {
  return <div className="bg-surface rounded-2xl border border-line p-6 text-center text-sm text-ink-muted">{msg}</div>;
}
