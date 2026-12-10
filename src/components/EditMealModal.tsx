"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, X, Globe2, Lock, Users, Search, UserPlus, Check, Trophy } from "lucide-react";
import { Avatar } from "@/components/Avatar";

type Friend = { id: string; username: string; displayName: string; avatarUrl: string | null };
type Competition = { id: string; title: string; type: string; joined?: boolean };
type MealLite = {
  id: string;
  caption: string | null;
  location: string | null;
  mealType: string | null;
  cuisine: string | null;
  isPublic: boolean;
  competitionId: string | null;
  // Per-eater values straight from DB row.
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sharedWith?: Friend[];
};

const MEAL_TYPES = ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK", "DESSERT"] as const;
type MealType = (typeof MEAL_TYPES)[number];

export function EditMealModal({
  open,
  meal,
  onClose,
  onSaved,
}: {
  open: boolean;
  meal: MealLite | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const sharedWith = meal?.sharedWith ?? [];
  const initialEaters = sharedWith.length + 1;

  // Full-plate values (UI shows + edits the full plate).
  const [calories, setCalories] = useState(0);
  const [protein, setProtein]   = useState(0);
  const [carbs, setCarbs]       = useState(0);
  const [fat, setFat]           = useState(0);
  const [fiber, setFiber]       = useState<number | null>(null);
  const [caption, setCaption]   = useState("");
  const [location, setLocation] = useState("");
  const [mealType, setMealType] = useState<MealType | "">("");
  const [cuisine, setCuisine]   = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [competitionId, setCompetitionId] = useState("");
  const [shared, setShared]     = useState<Friend[]>([]);

  const [comps, setComps] = useState<Competition[]>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Friend picker state — mirrors the log/page picker but standalone.
  const friendPickerRef = useRef<HTMLDivElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [friendQuery, setFriendQuery] = useState("");
  const [following, setFollowing] = useState<Friend[]>([]);
  const [globalResults, setGlobalResults] = useState<Friend[]>([]);
  const [searchingFriends, setSearchingFriends] = useState(false);

  // Hydrate state from meal each time the modal opens.
  useEffect(() => {
    if (!open || !meal) return;
    setCalories(Math.round(meal.caloriesKcal * initialEaters));
    setProtein(+(meal.proteinG * initialEaters).toFixed(1));
    setCarbs(+(meal.carbsG * initialEaters).toFixed(1));
    setFat(+(meal.fatG * initialEaters).toFixed(1));
    setFiber(meal.fiberG != null ? +(meal.fiberG * initialEaters).toFixed(1) : null);
    setCaption(meal.caption ?? "");
    setLocation(meal.location ?? "");
    setMealType((meal.mealType as MealType) || "");
    setCuisine(meal.cuisine ?? "");
    setIsPublic(meal.isPublic);
    setCompetitionId(meal.competitionId ?? "");
    setShared(sharedWith);
    setErr(null);
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, meal?.id]);

  // Load competitions + following list when modal opens.
  useEffect(() => {
    if (!open) return;
    fetch("/api/competitions?status=ACTIVE")
      .then((r) => r.json())
      .then((d) => setComps((d.competitions || []).filter((c: any) => c.joined)))
      .catch(() => {});
    fetch("/api/users/me/following")
      .then((r) => r.json())
      .then((d) => setFollowing((d.users ?? []) as Friend[]))
      .catch(() => {});
  }, [open]);

  // Click-outside for friend picker.
  useEffect(() => {
    if (!pickerOpen) return;
    function onDown(e: MouseEvent) {
      if (friendPickerRef.current && !friendPickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [pickerOpen]);

  // Global fallback search when local following filter has no hits.
  const followingFiltered = following.filter((u) => {
    const q = friendQuery.trim().toLowerCase();
    if (!q) return true;
    return u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
  });
  const shouldGlobalSearch = friendQuery.trim().length >= 2 && followingFiltered.length === 0;
  useEffect(() => {
    if (!shouldGlobalSearch) { setGlobalResults([]); return; }
    setSearchingFriends(true);
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(friendQuery.trim())}`)
        .then((r) => r.json())
        .then((d) => setGlobalResults((d.users ?? []) as Friend[]))
        .finally(() => setSearchingFriends(false));
    }, 220);
    return () => clearTimeout(t);
  }, [shouldGlobalSearch, friendQuery]);

  if (!open || !meal) return null;

  const eaters = (isPublic ? shared.length : 0) + 1;
  const perPerson = {
    calories: Math.round(calories / eaters),
    protein: +(protein / eaters).toFixed(1),
    carbs:   +(carbs / eaters).toFixed(1),
    fat:     +(fat / eaters).toFixed(1),
  };

  function addSharer(u: Friend) {
    if (shared.some((s) => s.id === u.id)) return;
    if (shared.length >= 9) return;
    setShared((prev) => [...prev, u]);
    setFriendQuery("");
    setPickerOpen(false);
  }
  function removeSharer(id: string) {
    setShared((prev) => prev.filter((s) => s.id !== id));
  }

  async function save() {
    setSaving(true); setErr(null);
    try {
      const body: any = {
        caloriesKcal: Math.max(0, Math.round(calories)),
        proteinG: Math.max(0, +protein),
        carbsG: Math.max(0, +carbs),
        fatG: Math.max(0, +fat),
        fiberG: fiber == null ? null : Math.max(0, +fiber),
        caption: caption.trim() || null,
        location: location.trim() || null,
        mealType: mealType || null,
        cuisine: cuisine.trim() || null,
        isPublic,
        competitionId: isPublic ? (competitionId || null) : null,
        sharedWithUserIds: isPublic ? shared.map((s) => s.id) : [],
      };
      if (!meal) return;
      const r = await fetch(`/api/meals/${meal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setErr(d.error || "Failed to save");
        return;
      }
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="bg-surface w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl shadow-soft max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-surface border-b border-line px-5 py-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Edit meal</h2>
          <button onClick={onClose} disabled={saving} aria-label="Close" className="text-ink-muted hover:text-ink">
            <X className="w-5 h-5"/>
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Macros */}
          <div>
            <div className="label mb-2">Macros (full plate)</div>
            <div className="grid grid-cols-2 gap-3">
              <NumField label="Calories (kcal)" value={calories} onChange={setCalories} step={5}/>
              <NumField label="Protein (g)"     value={protein}  onChange={setProtein}  step={0.5}/>
              <NumField label="Carbs (g)"       value={carbs}    onChange={setCarbs}    step={0.5}/>
              <NumField label="Fat (g)"         value={fat}      onChange={setFat}      step={0.5}/>
              <NumField label="Fiber (g)"       value={fiber ?? 0} onChange={(v) => setFiber(v)} step={0.5}/>
            </div>
            {isPublic && shared.length > 0 && (
              <div className="text-[11px] text-ink-faint mt-2">
                Per person: {perPerson.calories} kcal · {perPerson.protein}p · {perPerson.carbs}c · {perPerson.fat}f
              </div>
            )}
          </div>

          {/* Visibility */}
          <div>
            <div className="label mb-2">Visibility</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsPublic(true)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm ${isPublic ? "border-forest bg-forest-light text-forest font-semibold" : "border-line text-ink-muted"}`}
              >
                <Globe2 className="w-4 h-4"/> Public
              </button>
              <button
                type="button"
                onClick={() => setIsPublic(false)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm ${!isPublic ? "border-forest bg-forest-light text-forest font-semibold" : "border-line text-ink-muted"}`}
              >
                <Lock className="w-4 h-4"/> Private
              </button>
            </div>
            {!isPublic && (
              <div className="text-[11px] text-ink-faint mt-1.5">
                Going private removes this meal from the feed and any competition. Friends already shared with keep their copies.
              </div>
            )}
          </div>

          {/* Sharers */}
          {isPublic && (
            <div ref={friendPickerRef} className="relative">
              <div className="label mb-2 flex items-center gap-1.5"><Users className="w-3.5 h-3.5"/> Shared with</div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {shared.map((u) => (
                  <span key={u.id} className="inline-flex items-center gap-1 bg-forest-light text-forest text-xs font-semibold rounded-full pl-1 pr-2 py-0.5">
                    <Avatar url={u.avatarUrl} name={u.displayName} size="xs"/>
                    @{u.username}
                    <button onClick={() => removeSharer(u.id)} className="ml-0.5 text-forest/60 hover:text-forest">
                      <X className="w-3 h-3"/>
                    </button>
                  </span>
                ))}
                {shared.length < 9 && (
                  <button
                    type="button"
                    onClick={() => setPickerOpen((v) => !v)}
                    className="inline-flex items-center gap-1 border border-dashed border-line rounded-full px-2 py-0.5 text-xs text-ink-muted hover:border-forest hover:text-forest"
                  >
                    <UserPlus className="w-3 h-3"/> Add
                  </button>
                )}
              </div>
              {pickerOpen && (
                <div className="absolute z-10 left-0 right-0 mt-1 bg-surface border border-line rounded-xl shadow-soft max-h-64 overflow-auto">
                  <div className="flex items-center gap-2 px-3 py-2 border-b border-line">
                    <Search className="w-3.5 h-3.5 text-ink-muted"/>
                    <input
                      autoFocus
                      value={friendQuery}
                      onChange={(e) => setFriendQuery(e.target.value)}
                      placeholder="Search friends..."
                      className="flex-1 text-sm outline-none"
                    />
                  </div>
                  <div className="py-1">
                    {(shouldGlobalSearch ? globalResults : followingFiltered).map((u) => {
                      const already = shared.some((s) => s.id === u.id);
                      return (
                        <button
                          key={u.id}
                          disabled={already}
                          onClick={() => addSharer(u)}
                          className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-bg disabled:opacity-50"
                        >
                          <Avatar url={u.avatarUrl} name={u.displayName} size="xs"/>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold truncate">{u.displayName}</div>
                            <div className="text-[11px] text-ink-muted truncate">@{u.username}</div>
                          </div>
                          {already && <Check className="w-3.5 h-3.5 text-forest"/>}
                        </button>
                      );
                    })}
                    {shouldGlobalSearch && searchingFriends && (
                      <div className="px-3 py-3 text-xs text-ink-muted flex items-center gap-2">
                        <Loader2 className="w-3 h-3 animate-spin"/> Searching...
                      </div>
                    )}
                    {!searchingFriends && followingFiltered.length === 0 && globalResults.length === 0 && friendQuery.trim().length >= 2 && (
                      <div className="px-3 py-3 text-xs text-ink-muted">No matches.</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Competition (owner-only, public-only) */}
          {isPublic && comps.length > 0 && (
            <div>
              <div className="label mb-2 flex items-center gap-1.5"><Trophy className="w-3.5 h-3.5"/> Competition</div>
              <select
                value={competitionId}
                onChange={(e) => setCompetitionId(e.target.value)}
                className="w-full border border-line rounded-xl px-3 py-2 text-sm bg-surface"
              >
                <option value="">None</option>
                {comps.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>
          )}

          {/* Misc */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="label mb-1">Meal type</div>
              <select
                value={mealType}
                onChange={(e) => setMealType((e.target.value as MealType) || "")}
                className="w-full border border-line rounded-xl px-3 py-2 text-sm bg-surface"
              >
                <option value="">—</option>
                {MEAL_TYPES.map((t) => <option key={t} value={t}>{t.toLowerCase()}</option>)}
              </select>
            </div>
            <div>
              <div className="label mb-1">Cuisine</div>
              <input
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                placeholder="e.g. Indian"
                className="w-full border border-line rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <div className="label mb-1">Location</div>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Bandra"
              maxLength={100}
              className="w-full border border-line rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <div className="label mb-1">Caption</div>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption..."
              maxLength={300}
              rows={2}
              className="w-full border border-line rounded-xl px-3 py-2 text-sm resize-none"
            />
          </div>

          {err && <div className="text-sm text-terra bg-terra-light rounded-xl px-3 py-2 border border-terra/20">{err}</div>}
        </div>

        <div className="sticky bottom-0 bg-surface border-t border-line px-5 py-3 flex gap-2">
          <button onClick={onClose} disabled={saving} className="btn-ghost flex-1">Cancel</button>
          <button onClick={save} disabled={saving} className="btn-primary flex-1">
            {saving ? <Loader2 className="w-4 h-4 animate-spin"/> : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

function NumField({
  label, value, onChange, step,
}: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label className="block">
      <div className="text-[11px] text-ink-muted mb-0.5">{label}</div>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={step ?? 1}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="w-full border border-line rounded-xl px-3 py-2 text-sm"
      />
    </label>
  );
}
