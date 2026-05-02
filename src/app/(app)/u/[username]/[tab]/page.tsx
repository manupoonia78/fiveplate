"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, notFound } from "next/navigation";
import Link from "next/link";
import { Loader2, Flame, MapPin } from "lucide-react";
import { BackButton } from "@/components/BackButton";
import { Avatar } from "@/components/Avatar";
import { cn } from "@/lib/utils";

type RowUser = {
  id: string; username: string; displayName: string; avatarUrl: string | null;
  city: string | null; bio: string | null; currentStreak: number; totalMeals: number;
  isFollowing: boolean; isMe: boolean;
};

export default function FollowersFollowingPage() {
  const router = useRouter();
  const { username, tab } = useParams<{ username: string; tab: string }>();
  const [data, setData] = useState<{ users: RowUser[]; target?: { displayName: string } } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (tab !== "followers" && tab !== "following") notFound();

  async function load() {
    const res = await fetch(`/api/users/${username}/${tab}`);
    if (!res.ok) { setData({ users: [] }); return; }
    setData(await res.json());
  }
  useEffect(() => { load(); }, [username, tab]);

  async function toggleFollow(u: RowUser) {
    setBusy(u.id);
    const optimistic = !u.isFollowing;
    setData((d) => d && ({ ...d, users: d.users.map((x) => x.id === u.id ? { ...x, isFollowing: optimistic } : x) }));
    const res = await fetch(`/api/users/${u.username}/follow`, { method: "POST" });
    if (!res.ok) {
      setData((d) => d && ({ ...d, users: d.users.map((x) => x.id === u.id ? { ...x, isFollowing: !optimistic } : x) }));
    }
    setBusy(null);
  }

  return (
    <div>
      <BackButton fallback={`/u/${username}`}/>

      <div className="mb-4">
        <h1 className="font-display text-2xl font-bold capitalize">{tab}</h1>
        {data?.target && (
          <p className="text-sm text-ink-muted">
            of <Link className="text-amber font-semibold" href={`/u/${username}`}>{data.target.displayName}</Link>
          </p>
        )}
      </div>

      {!data && <div className="bg-white rounded-2xl border border-line p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto"/></div>}

      {data && data.users.length === 0 && (
        <div className="bg-white rounded-2xl border border-line p-10 text-center">
          <div className="text-4xl mb-3">👥</div>
          <p className="text-sm text-ink-muted">
            {tab === "followers" ? "No followers yet." : "Not following anyone yet."}
          </p>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-line shadow-soft overflow-hidden">
        {data?.users.map((u, i) => (
          <div key={u.id}
            className={cn(
              "flex items-center gap-3 p-3",
              i !== data.users.length - 1 && "border-b border-line"
            )}>
            <Link href={`/u/${u.username}`}>
              <Avatar url={u.avatarUrl} name={u.displayName} size="md"/>
            </Link>
            <Link href={`/u/${u.username}`} className="flex-1 min-w-0">
              <div className="font-semibold text-sm truncate">{u.displayName}</div>
              <div className="text-xs text-ink-muted truncate">@{u.username}</div>
              <div className="flex items-center gap-2.5 mt-0.5 text-[11px] text-ink-faint">
                {u.city && <span className="flex items-center gap-0.5"><MapPin className="w-3 h-3"/>{u.city}</span>}
                {u.currentStreak > 0 && <span className="flex items-center gap-0.5"><Flame className="w-3 h-3 text-amber"/>{u.currentStreak}d</span>}
                <span>{u.totalMeals} meals</span>
              </div>
            </Link>
            {!u.isMe && (
              <button onClick={() => toggleFollow(u)} disabled={busy === u.id}
                className={u.isFollowing ? "btn-ghost text-xs py-1.5 px-3" : "btn-primary text-xs py-1.5 px-3"}>
                {u.isFollowing ? "Following" : "Follow"}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
