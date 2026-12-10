"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Loader2, MapPin, Users, Camera } from "lucide-react";
import { BackButton } from "@/components/BackButton";
import { Avatar } from "@/components/Avatar";
import { timeAgo } from "@/lib/utils";

export default function PlaceDetail() {
  const { location } = useParams<{ location: string }>();
  const decoded = decodeURIComponent(location);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch(`/api/explore/place/${encodeURIComponent(decoded)}`)
      .then((r) => r.json()).then(setData);
  }, [decoded]);

  if (!data) return <div className="bg-surface rounded-2xl border border-line p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto"/></div>;
  if (data.error) {
    return (
      <div>
        <BackButton fallback="/explore"/>
        <div className="bg-surface rounded-2xl border border-line p-10 text-center">
          <div className="text-4xl mb-3">📍</div>
          <p className="font-semibold">No logs from "{decoded}"</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <BackButton fallback="/explore"/>

      <div className="bg-surface rounded-2xl border border-line shadow-soft overflow-hidden mb-4">
        <div className="aspect-[16/8] bg-bg overflow-hidden">
          {data.meals[0]?.imageUrl && <img src={data.meals[0].imageUrl} className="w-full h-full object-cover"/>}
        </div>
        <div className="p-5">
          <div className="flex items-center gap-2 mb-1">
            <MapPin className="w-4 h-4 text-pulse"/>
            <h1 className="font-display text-2xl font-bold">{data.location}</h1>
          </div>
          <div className="flex items-center gap-3 text-sm text-ink-muted">
            <span>{data.logCount} {data.logCount === 1 ? "log" : "logs"}</span>
            <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5"/> {data.userCount} {data.userCount === 1 ? "person" : "people"}</span>
          </div>

          {data.topDishes.length > 0 && (
            <div className="mt-4">
              <div className="text-[10px] text-ink-faint uppercase font-semibold tracking-wider mb-1.5">Top dishes</div>
              <div className="flex flex-wrap gap-1.5">
                {data.topDishes.map((d: any) => (
                  <Link key={d.name} href={`/explore/dish/${encodeURIComponent(d.name)}`}
                    className="pill hover:bg-pulse-light hover:text-pulse transition cursor-pointer">
                    {d.name} <span className="font-bold">·{d.count}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <Link href={`/log`} className="btn-amber w-full mt-4">
            <Camera className="w-4 h-4"/> Log a meal here
          </Link>
        </div>
      </div>

      <h2 className="font-display text-xl font-semibold mb-2 px-1">All logs</h2>
      <div className="grid grid-cols-2 gap-3">
        {data.meals.map((m: any) => (
          <Link key={m.id} href={`/meal/${m.id}`}
            className="bg-surface rounded-2xl border border-line shadow-soft overflow-hidden group hover:shadow-md transition">
            <div className="relative aspect-square bg-bg overflow-hidden">
              {m.imageUrl ? (
                <img src={m.imageUrl} className="w-full h-full object-cover group-hover:scale-105 transition"/>
              ) : (
                <div className="w-full h-full bg-amber-light/50 grid place-items-center text-amber px-2 text-center">
                  <span className="font-display font-bold text-sm line-clamp-3">{m.mealName}</span>
                </div>
              )}
            </div>
            <div className="p-2.5">
              <div className="font-semibold text-xs truncate">{m.mealName}</div>
              <div className="flex items-center gap-2 mt-1">
                <Avatar url={m.user.avatarUrl} name={m.user.displayName} size="xs"/>
                <div className="text-[10px] text-ink-faint truncate">{m.user.displayName} · {timeAgo(m.createdAt)}</div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
