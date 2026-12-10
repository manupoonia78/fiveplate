"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Heart, MessageCircle, Loader2 } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { timeAgo, cn } from "@/lib/utils";

type Notif = {
  id: string;
  type: "LIKE" | "COMMENT";
  preview?: string | null;
  readAt?: string | null;
  createdAt: string;
  actor: { id: string; username: string; displayName: string; avatarUrl: string | null };
  meal:  { id: string; mealName: string; imageUrl: string | null } | null;
};

const POLL_MS = 60_000; // refetch unread count every minute while page is open

export function NotificationsBell() {
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/notifications", { cache: "no-store" });
      const d = await r.json();
      if (r.ok) {
        setItems(d.items ?? []);
        setUnread(d.unreadCount ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch + slow poll. Visibility-gated so we don't burn requests
  // while the tab is backgrounded.
  useEffect(() => {
    load();
    const onVis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVis);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [load]);

  // Click-outside to close.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      await load();
      // Mark all read on open. Optimistically zero the badge.
      if (unread > 0) {
        setUnread(0);
        setItems((xs) => xs.map((n) => n.readAt ? n : { ...n, readAt: new Date().toISOString() }));
        fetch("/api/notifications", { method: "POST" }).catch(() => {});
      }
    }
  }

  return (
    <div className="relative" ref={popoverRef}>
      <button
        onClick={toggle}
        aria-label="Notifications"
        className="relative w-9 h-9 rounded-full bg-surface border border-line shadow-soft grid place-items-center hover:bg-bg active:scale-95 transition"
      >
        <Bell className="w-4 h-4 text-ink"/>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-terra text-white text-[10px] font-bold grid place-items-center ring-2 ring-bg">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-11 z-30 w-[min(92vw,360px)] bg-surface border border-line rounded-2xl shadow-soft overflow-hidden animate-[notifFade_180ms_ease-out]"
          role="dialog"
          aria-label="Notifications"
        >
          <div className="px-4 py-2.5 border-b border-line flex items-center justify-between">
            <div className="font-semibold text-sm">Notifications</div>
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-ink-faint"/>}
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {items.length === 0 && !loading && (
              <div className="px-4 py-8 text-center text-sm text-ink-muted">
                <Bell className="w-6 h-6 mx-auto mb-2 text-ink-faint"/>
                Nothing yet. When someone likes or comments on your food, you'll see it here.
              </div>
            )}
            {items.map((n) => <Row key={n.id} n={n} onClick={() => setOpen(false)}/>)}
          </div>
        </div>
      )}

      <style jsx global>{`
        @keyframes notifFade {
          from { transform: translateY(-4px); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
      `}</style>
    </div>
  );
}

function Row({ n, onClick }: { n: Notif; onClick: () => void }) {
  const isLike = n.type === "LIKE";
  const verb = isLike ? "liked your meal" : "commented on your meal";
  const href = n.meal ? `/meal/${n.meal.id}` : `/u/${n.actor.username}`;
  const unread = !n.readAt;

  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "flex gap-3 px-4 py-3 border-b border-line last:border-0 hover:bg-bg transition",
        unread && "bg-amber-light/30"
      )}
    >
      <div className="relative shrink-0">
        <Avatar url={n.actor.avatarUrl} name={n.actor.displayName} size="sm"/>
        <div className={cn(
          "absolute -bottom-1 -right-1 w-5 h-5 rounded-full grid place-items-center text-white ring-2 ring-white",
          isLike ? "bg-terra" : "bg-forest"
        )}>
          {isLike ? <Heart className="w-2.5 h-2.5 fill-current"/> : <MessageCircle className="w-2.5 h-2.5"/>}
        </div>
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-sm leading-snug">
          <span className="font-semibold">{n.actor.displayName}</span>
          <span className="text-ink-muted"> {verb}</span>
          {n.meal?.mealName && (
            <span className="text-ink-muted"> · <span className="text-ink">{n.meal.mealName}</span></span>
          )}
        </div>
        {n.preview && (
          <div className="text-xs text-ink-muted mt-0.5 line-clamp-2">"{n.preview}"</div>
        )}
        <div className="text-[11px] text-ink-faint mt-0.5">{timeAgo(n.createdAt)}</div>
      </div>

      {n.meal?.imageUrl && (
        <img src={n.meal.imageUrl} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0"/>
      )}
    </Link>
  );
}
