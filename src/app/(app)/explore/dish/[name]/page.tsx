"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Loader2, TrendingUp, Camera } from "lucide-react";
import { BackButton } from "@/components/BackButton";
import { Avatar } from "@/components/Avatar";
import { timeAgo } from "@/lib/utils";

export default function DishDetail() {
  const { name } = useParams<{ name: string }>();
  const decoded = decodeURIComponent(name);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch(`/api/explore/dish/${encodeURIComponent(decoded)}`)
      .then((r) => r.json()).then(setData);
  }, [decoded]);

  if (!data) return <div className="bg-surface rounded-2xl border border-line p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto"/></div>;
  if (data.error) {
    return (
      <div>
        <BackButton fallback="/explore"/>
        <div className="bg-surface rounded-2xl border border-line p-10 text-center">
          <div className="text-4xl mb-3">🤷</div>
          <p className="font-semibold">No logs for "{decoded}"</p>
          <p className="text-sm text-ink-muted mt-1">Be the first to log it.</p>
          <Link href="/log" className="btn-amber mt-4 inline-flex"><Camera className="w-4 h-4"/> Log this</Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <BackButton fallback="/explore"/>

      <div className="bg-surface rounded-2xl border border-line shadow-soft overflow-hidden mb-4">
        <div className="aspect-[16/9] bg-bg overflow-hidden">
          {data.meals[0]?.imageUrl ? (
            <img src={data.meals[0].imageUrl} className="w-full h-full object-cover"/>
          ) : (
            <div className="w-full h-full bg-amber-light/40 grid place-items-center text-amber font-display text-2xl font-bold">{data.name}</div>
          )}
        </div>
        <div className="p-5">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="pill-amber"><TrendingUp className="w-3 h-3"/> {data.logCount} logs</span>
            {data.cuisine && <span className="pill">{data.cuisine}</span>}
            {data.isVeg && <span className="pill-forest">🌱 Veg</span>}
          </div>
          <h1 className="font-display text-2xl font-bold">{data.name}</h1>
          <p className="text-sm text-ink-muted mt-1">Average macros across all logs</p>

          <div className="flex items-center justify-between bg-bg rounded-xl px-3 py-2.5 mt-3">
            <Avg label="Cal" v={data.avg.cal} c="rgb(var(--amber))"/>
            <Sep/>
            <Avg label="Protein" v={`${data.avg.protein}g`} c="rgb(var(--forest))"/>
            <Sep/>
            <Avg label="Carbs" v={`${data.avg.carbs}g`} c="rgb(var(--terra))"/>
            <Sep/>
            <Avg label="Fat" v={`${data.avg.fat}g`} c="rgb(var(--plum))"/>
          </div>

          <Link href={`/log`} className="btn-amber w-full mt-4">
            <Camera className="w-4 h-4"/> Log this dish
          </Link>
        </div>
      </div>

      <h2 className="font-display text-xl font-semibold mb-2 px-1">Recent logs</h2>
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
            <div className="p-2.5 space-y-1">
              <div className="flex items-center gap-2">
                <Avatar url={m.user.avatarUrl} name={m.user.displayName} size="xs"/>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{m.user.displayName}</div>
                  <div className="text-[10px] text-ink-faint">{timeAgo(m.createdAt)}</div>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-0.5 bg-bg rounded-lg py-1 text-center">
                <Mini v={m.caloriesKcal} l="cal" c="rgb(var(--amber))"/>
                <Mini v={`${Math.round(m.proteinG)}g`} l="P" c="rgb(var(--forest))"/>
                <Mini v={`${Math.round(m.carbsG)}g`} l="C" c="rgb(var(--terra))"/>
                <Mini v={`${Math.round(m.fatG)}g`} l="F" c="rgb(var(--plum))"/>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function Avg({ label, v, c }: { label: string; v: string | number; c: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-base font-bold" style={{ color: c }}>{v}</span>
      <span className="text-[9px] text-ink-faint uppercase font-medium">{label}</span>
    </div>
  );
}
function Sep() { return <div className="w-px h-7 bg-line"/>; }
function Mini({ v, l, c }: { v: string | number; l: string; c: string }) {
  return (
    <div className="flex flex-col items-center leading-tight">
      <span className="text-[11px] font-bold" style={{ color: c }}>{v}</span>
      <span className="text-[8px] text-ink-faint uppercase font-semibold">{l}</span>
    </div>
  );
}
