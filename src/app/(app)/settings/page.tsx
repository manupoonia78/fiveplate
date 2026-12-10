"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Camera, X, Check, User as UserIcon, Salad, Target, Sparkles } from "lucide-react";
import Link from "next/link";
import { BackButton } from "@/components/BackButton";
import { Avatar } from "@/components/Avatar";
import imageCompression from "browser-image-compression";
import { cn } from "@/lib/utils";

type Me = {
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  bio: string | null;
  city: string | null;
  country: string;
  isVeg: boolean;
  dietaryTags: string[];
  dailyCalories: number | null;
  dailyProteinG: number | null;
  dailyCarbsG: number | null;
  dailyFatG: number | null;
};

const DIETARY_TAG_OPTIONS = ["vegan", "gluten_free", "lactose_intolerant", "keto", "paleo", "halal", "kosher", "low_carb", "high_protein"];

export default function SettingsPage() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  const [me, setMe] = useState<Me | null>(null);
  const [form, setForm] = useState({
    displayName: "", bio: "", city: "", isVeg: false, dietaryTags: [] as string[],
    avatarUrl: null as string | null,
    dailyCalories: "" as string, dailyProteinG: "" as string,
    dailyCarbsG: "" as string,   dailyFatG: "" as string,
  });
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me").then(r => r.json()).then((d) => {
      if (!d.user) { router.push("/login"); return; }
      const u = d.user as Me;
      setMe(u);
      setForm({
        displayName: u.displayName || "",
        bio: u.bio || "",
        city: u.city || "",
        isVeg: u.isVeg,
        dietaryTags: u.dietaryTags || [],
        avatarUrl: u.avatarUrl,
        dailyCalories: u.dailyCalories?.toString() ?? "",
        dailyProteinG: u.dailyProteinG?.toString() ?? "",
        dailyCarbsG:   u.dailyCarbsG?.toString() ?? "",
        dailyFatG:     u.dailyFatG?.toString() ?? "",
      });
    });
  }, [router]);

  function toggleTag(t: string) {
    setForm((f) => ({
      ...f,
      dietaryTags: f.dietaryTags.includes(t) ? f.dietaryTags.filter((x) => x !== t) : [...f.dietaryTags, t],
    }));
  }

  async function pickAvatar(file: File) {
    setError(null); setUploadingAvatar(true);
    try {
      const compressed = await imageCompression(file, { maxSizeMB: 0.5, maxWidthOrHeight: 512, useWebWorker: true });
      const fd = new FormData();
      fd.append("image", compressed, file.name);
      const res = await fetch("/api/upload/avatar", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Couldn't upload avatar"); return; }
      setForm((f) => ({ ...f, avatarUrl: data.url }));
    } catch (e: any) {
      setError(e?.message || "Avatar upload failed");
    } finally { setUploadingAvatar(false); }
  }

  function clearAvatar() {
    setForm((f) => ({ ...f, avatarUrl: null }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!me) return;
    setError(null); setSaving(true);
    try {
      const res = await fetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: form.displayName,
          bio: form.bio || null,
          city: form.city || null,
          isVeg: form.isVeg,
          dietaryTags: form.dietaryTags,
          avatarUrl: form.avatarUrl,
          dailyCalories: form.dailyCalories === "" ? null : Number(form.dailyCalories),
          dailyProteinG: form.dailyProteinG === "" ? null : Number(form.dailyProteinG),
          dailyCarbsG:   form.dailyCarbsG   === "" ? null : Number(form.dailyCarbsG),
          dailyFatG:     form.dailyFatG     === "" ? null : Number(form.dailyFatG),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || data.error || "Save failed");
        return;
      }
      router.push(`/u/${me.username}`);
      router.refresh();
    } finally { setSaving(false); }
  }

  if (!me) return <div className="bg-surface rounded-2xl border border-line p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto"/></div>;

  return (
    <div>
      <BackButton fallback={`/u/${me.username}`}/>
      <h1 className="font-display text-3xl font-bold mb-1">Edit profile</h1>
      <p className="text-sm text-ink-muted mb-5">Update how you appear to others.</p>

      <form onSubmit={save} className="space-y-5">
        {/* Avatar + basics — single section */}
        <SectionHeader icon={<UserIcon className="w-4 h-4"/>} title="Profile" desc="Avatar, name, bio"/>
        <div className="bg-surface rounded-2xl border border-line shadow-soft p-5">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar url={form.avatarUrl} name={me.displayName} size="xl" rounded="2xl"/>
              {form.avatarUrl && (
                <button type="button" onClick={clearAvatar}
                  className="absolute -top-1 -right-1 w-6 h-6 grid place-items-center rounded-full bg-ink text-bg shadow">
                  <X className="w-3 h-3"/>
                </button>
              )}
              {uploadingAvatar && (
                <div className="absolute inset-0 grid place-items-center bg-white/80 rounded-2xl">
                  <Loader2 className="w-5 h-5 animate-spin text-pulse"/>
                </div>
              )}
            </div>
            <div>
              <button type="button" onClick={() => fileInput.current?.click()}
                disabled={uploadingAvatar}
                className="btn-ghost text-sm">
                <Camera className="w-4 h-4"/> {form.avatarUrl ? "Change" : "Upload photo"}
              </button>
              <p className="text-[11px] text-ink-faint mt-1.5">JPEG / PNG · auto-compressed to 512px</p>
            </div>
          </div>
        </div>

        {/* Basics */}
        <div className="bg-surface rounded-2xl border border-line shadow-soft p-5 space-y-4 -mt-4">
          <div>
            <label className="label">Username</label>
            <input className="input bg-bg cursor-not-allowed text-ink-muted" disabled value={`@${me.username}`}/>
            <p className="text-[11px] text-ink-faint mt-1">Usernames can't be changed.</p>
          </div>
          <div>
            <label className="label">Display name</label>
            <input className="input" required maxLength={60} value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}/>
          </div>
          <div>
            <label className="label">Bio</label>
            <textarea className="input" rows={3} maxLength={200} placeholder="Tell people what you eat..."
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}/>
            <div className="text-right text-[11px] text-ink-faint mt-1">{form.bio.length}/200</div>
          </div>
          <div>
            <label className="label">City</label>
            <input className="input" maxLength={60} placeholder="Bangalore" value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}/>
            <p className="text-[11px] text-ink-faint mt-1">Used to match you with city competitions.</p>
          </div>
        </div>

        {/* Dietary */}
        <SectionHeader icon={<Salad className="w-4 h-4"/>} title="Diet" desc="Filters and tags"/>
        <div className="bg-surface rounded-2xl border border-line shadow-soft p-5 space-y-4 -mt-4">
          <div>
            <label className="label">Diet</label>
            <button type="button"
              onClick={() => setForm({ ...form, isVeg: !form.isVeg })}
              className={cn(
                "w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition",
                form.isVeg ? "border-forest/40 bg-forest-light text-forest" : "border-line bg-surface"
              )}>
              <span>🌱 Primarily vegetarian</span>
              <span className={cn(
                "w-10 h-6 rounded-full p-0.5 transition",
                form.isVeg ? "bg-forest" : "bg-line"
              )}>
                <span className={cn(
                  "block w-5 h-5 rounded-full bg-surface transition",
                  form.isVeg ? "translate-x-4" : "translate-x-0"
                )}/>
              </span>
            </button>
          </div>

          <div>
            <label className="label">Dietary tags</label>
            <div className="flex flex-wrap gap-2">
              {DIETARY_TAG_OPTIONS.map((t) => {
                const active = form.dietaryTags.includes(t);
                return (
                  <button key={t} type="button" onClick={() => toggleTag(t)}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs font-semibold border transition capitalize",
                      active ? "bg-forest text-white border-forest"
                             : "bg-surface border-line text-ink-muted hover:border-ink/20"
                    )}>
                    {active && <Check className="w-3 h-3 inline mr-1"/>}
                    {t.replace(/_/g, " ")}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Daily macro goals */}
        <SectionHeader icon={<Target className="w-4 h-4"/>} title="Daily goals" desc="Targets per day · weekly = ×7"/>
        <div id="goals" className="bg-surface rounded-2xl border border-line shadow-soft p-5 space-y-4 scroll-mt-20 -mt-4">
          {/* AI plan CTA */}
          <Link href="/goals/plan"
            className="flex items-center gap-3 p-3 rounded-2xl bg-gradient-to-br from-pulse-light to-bg border border-pulse/20 hover:border-pulse/40 transition">
            <div className="w-10 h-10 rounded-xl bg-surface text-pulse grid place-items-center shadow-soft shrink-0">
              <Sparkles className="w-5 h-5"/>
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-sm text-pulse">Let AI build it for you</div>
              <div className="text-[11px] text-pulse/80">A 1-min survey → a tailored macro plan</div>
            </div>
            <Check className="w-4 h-4 text-pulse"/>
          </Link>
          <div className="flex items-center gap-3 text-[11px] text-ink-faint uppercase font-semibold tracking-wider">
            <div className="flex-1 h-px bg-line"/> or set manually <div className="flex-1 h-px bg-line"/>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <GoalField label="Calories" unit="kcal" color="rgb(var(--amber))"
              value={form.dailyCalories} onChange={(v) => setForm({ ...form, dailyCalories: v })}/>
            <GoalField label="Protein"  unit="g"    color="rgb(var(--forest))"
              value={form.dailyProteinG} onChange={(v) => setForm({ ...form, dailyProteinG: v })}/>
            <GoalField label="Carbs"    unit="g"    color="rgb(var(--terra))"
              value={form.dailyCarbsG}   onChange={(v) => setForm({ ...form, dailyCarbsG: v })}/>
            <GoalField label="Fat"      unit="g"    color="rgb(var(--plum))"
              value={form.dailyFatG}     onChange={(v) => setForm({ ...form, dailyFatG: v })}/>
          </div>
          <p className="text-[11px] text-ink-faint">
            Weekly goals on your profile auto-derive from these (×7).
          </p>
        </div>

        {error && <div className="text-sm text-terra bg-terra-light rounded-xl px-3 py-2 border border-terra/20">{error}</div>}

        <div className="flex gap-2">
          <button type="button" onClick={() => router.push(`/u/${me.username}`)} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn-amber flex-1">
            {saving ? <><Loader2 className="w-4 h-4 animate-spin"/> Saving…</> : "Save changes"}
          </button>
        </div>
      </form>

      <input ref={fileInput} type="file" accept="image/*" className="hidden"
        onChange={(e) => e.target.files?.[0] && pickAvatar(e.target.files[0])}/>
    </div>
  );
}

function SectionHeader({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="flex items-center gap-2.5 px-1 mt-1">
      <span className="w-7 h-7 rounded-xl bg-pulse-light text-pulse grid place-items-center">{icon}</span>
      <div>
        <div className="font-semibold text-sm">{title}</div>
        <div className="text-[11px] text-ink-faint">{desc}</div>
      </div>
    </div>
  );
}

function GoalField({ label, unit, color, value, onChange }: { label: string; unit: string; color: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-xs font-semibold text-ink">{label}</span>
        <span className="text-[10px] text-ink-faint uppercase font-semibold">{unit}/day</span>
      </div>
      <input
        type="text"
        inputMode="decimal"
        className="w-full px-3 py-2.5 rounded-xl border border-line bg-bg text-center font-bold text-base outline-none focus:border-ink/30 focus:ring-2 focus:ring-pulse/20"
        style={{ color }}
        value={value}
        placeholder="—"
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const next = e.target.value;
          if (next !== "" && !/^\d*\.?\d*$/.test(next)) return;
          onChange(next);
        }}
        onBlur={(e) => {
          const v = e.currentTarget.value;
          if (v.endsWith(".")) onChange(v.slice(0, -1));
        }}
      />
    </label>
  );
}
