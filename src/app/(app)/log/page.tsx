"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Globe2, ImagePlus, Loader2, Lock, RefreshCw, Sparkles, Users, X } from "lucide-react";
import imageCompression from "browser-image-compression";
import { normalizeImage } from "@/lib/image";
import { Select } from "@/components/Select";
import { Avatar } from "@/components/Avatar";

type Analysis = {
  meal_name: string;
  meal_name_local?: string;
  cuisine?: string;
  serving_size_g?: number;
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g?: number;
  sugar_g?: number;
  sodium_mg?: number;
  is_vegetarian?: boolean;
  main_ingredients?: string[];
  confidence?: string;
  analyzer?: "matcher" | "legacy";
  // Cache provenance — passed through to /api/meals so the save endpoint
  // knows whether to upsert into the Dish cache.
  cacheSource?: "dish-cache" | "gemini-dish";
  dishId?: number | null;
  standardServingG?: number;
};

type ActiveCompetition = { id: string; title: string; type: string };
type Friend = { id: string; username: string; displayName: string; avatarUrl: string | null };

const SUGGESTIONS = [
  "Chicken Biryani", "Masala Dosa", "Idli Sambar", "Butter Chicken",
  "Paneer Tikka", "Dal Makhani", "Rajma Chawal", "Aloo Paratha",
  "Margherita Pizza", "Caesar Salad", "Cheeseburger", "Spaghetti Carbonara",
  "Avocado Toast", "Greek Yogurt Bowl", "Chicken Caesar Wrap",
];

export default function LogMealPage() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const friendPickerRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<"snap" | "analyzing" | "confirm">("snap");

  // Step 1 inputs
  const [dishName, setDishName] = useState("");
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // After analyze
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  // Snapshot of the macros as Gemini/cache returned them. We compare against
  // current `analysis` at post time to know whether the user edited macros —
  // edits drive the Dish cache `editedCount` vs. `confirmedCount` split.
  const [originalMacros, setOriginalMacros] = useState<{ kcal: number; p: number; c: number; f: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [mealType, setMealType] = useState<string>("");
  const [isPublic, setIsPublic] = useState(true);
  const [competitionId, setCompetitionId] = useState<string>("");
  const [comps, setComps] = useState<ActiveCompetition[]>([]);

  // Sharing with friends — splits macros equally across creator + sharers.
  const [sharedWith, setSharedWith] = useState<Friend[]>([]);
  const [friendQuery, setFriendQuery] = useState("");
  const [friendPickerOpen, setFriendPickerOpen] = useState(false);
  const [following, setFollowing] = useState<Friend[]>([]);
  const [globalResults, setGlobalResults] = useState<Friend[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [searchingFriends, setSearchingFriends] = useState(false);
  const [followBusy, setFollowBusy] = useState<string | null>(null);

  // Load my following list once when the picker opens.
  useEffect(() => {
    if (!friendPickerOpen) return;
    if (following.length > 0) return;
    fetch("/api/users/me/following")
      .then((r) => r.json())
      .then((d) => {
        const list = (d.users || []) as Friend[];
        setFollowing(list);
        setFollowingIds(new Set(list.map((u) => u.id)));
      })
      .catch(() => {});
  }, [friendPickerOpen, following.length]);

  // When the local following filter has no hits and the user typed 2+ chars,
  // fall back to a global search so they can add (and follow) anyone.
  const followingFiltered = following.filter((u) => {
    const q = friendQuery.trim().toLowerCase();
    if (!q) return true;
    return u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
  });
  const shouldGlobalSearch = friendQuery.trim().length >= 2 && followingFiltered.length === 0;

  useEffect(() => {
    if (!shouldGlobalSearch) { setGlobalResults([]); return; }
    setSearchingFriends(true);
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(friendQuery.trim())}`)
        .then((r) => r.json())
        .then((d) => setGlobalResults((d.people || []).filter((p: any) => !p.isMe)))
        .finally(() => setSearchingFriends(false));
    }, 200);
    return () => clearTimeout(t);
  }, [shouldGlobalSearch, friendQuery]);

  useEffect(() => {
    if (!friendPickerOpen) return;
    function onDown(e: MouseEvent) {
      if (friendPickerRef.current && !friendPickerRef.current.contains(e.target as Node)) {
        setFriendPickerOpen(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [friendPickerOpen]);

  async function followUser(u: Friend) {
    if (followBusy) return;
    setFollowBusy(u.id);
    try {
      const res = await fetch(`/api/users/${u.username}/follow`, { method: "POST" });
      const d = await res.json();
      if (d.following) {
        setFollowingIds((prev) => new Set(prev).add(u.id));
        setFollowing((prev) => prev.some((p) => p.id === u.id) ? prev : [u, ...prev]);
      }
    } finally {
      setFollowBusy(null);
    }
  }

  useEffect(() => {
    fetch("/api/competitions?status=ACTIVE").then(r => r.json()).then((d) => {
      setComps((d.competitions || []).filter((c: any) => c.joined));
    }).catch(() => {});
  }, []);

  async function selectFile(file: File) {
    setError(null);
    try {
      const normalized = await normalizeImage(file);
      const compressed = await imageCompression(normalized, { maxSizeMB: 1.2, maxWidthOrHeight: 1600, useWebWorker: true });
      setPickedFile(compressed as unknown as File);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(compressed));
    } catch (e: any) {
      setError(e?.message || "Couldn't read that photo.");
    }
  }

  function clearPhoto() {
    setPickedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  }

  async function startAnalyze() {
    if (!dishName.trim() && !pickedFile) return;
    setError(null);
    setStep("analyzing");
    try {
      const fd = new FormData();
      if (pickedFile) fd.append("image", pickedFile);
      if (dishName.trim()) fd.append("name", dishName.trim());
      const res = await fetch("/api/meals/analyze", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error === "not_food" ? "We couldn't recognise food in that photo."
          : data.error === "daily_limit_reached" ? "Daily analyse limit hit (20). Try tomorrow."
          : data.error === "ai_failed" ? "AI couldn't analyze this photo right now. Try again in a moment."
          : "Analysis failed. Try again.");
        setStep("snap");
        return;
      }
      setImageUrl(data.imageUrl);
      setAnalysis(data.analysis);
      setOriginalMacros({
        kcal: data.analysis.calories_kcal,
        p: data.analysis.protein_g,
        c: data.analysis.carbs_g,
        f: data.analysis.fat_g,
      });
      setStep("confirm");
    } catch (e: any) {
      setError(e?.message || "Something went wrong");
      setStep("snap");
    }
  }

  async function post() {
    if (!analysis) return;
    setPosting(true); setError(null);

    // Edit detection — if any top-level macro drifted >10% from the original,
    // mark userEdited=true so the Dish cache writes go to editedCount, not
    // confirmedCount. 10% mirrors the legacy correction-log threshold.
    const userEdited = !!originalMacros && (
      pct(analysis.calories_kcal, originalMacros.kcal) > 0.10 ||
      pct(analysis.protein_g,    originalMacros.p)    > 0.10 ||
      pct(analysis.carbs_g,      originalMacros.c)    > 0.10 ||
      pct(analysis.fat_g,        originalMacros.f)    > 0.10
    );

    try {
      const res = await fetch("/api/meals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrl: imageUrl || undefined,
          caption: caption || undefined,
          location: location || undefined,
          mealType: mealType || undefined,
          isPublic,
          competitionId: isPublic ? (competitionId || null) : null,
          sharedWithUserIds: isPublic ? sharedWith.map((f) => f.id) : [],
          userEdited,
          mealName: analysis.meal_name,
          mealNameLocal: analysis.meal_name_local,
          cuisine: analysis.cuisine,
          servingSizeG: analysis.serving_size_g,
          caloriesKcal: analysis.calories_kcal,
          proteinG: analysis.protein_g,
          carbsG: analysis.carbs_g,
          fatG: analysis.fat_g,
          fiberG: analysis.fiber_g,
          sugarG: analysis.sugar_g,
          sodiumMg: analysis.sodium_mg,
          isVegetarian: analysis.is_vegetarian,
          mainIngredients: analysis.main_ingredients ?? [],
          aiConfidence: analysis.confidence,
          cacheSource: analysis.cacheSource,
          cachedDishId: analysis.dishId ?? null,
          standardServingG: analysis.standardServingG,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed to post"); return; }
      router.push("/feed"); router.refresh();
    } finally { setPosting(false); }
  }

  function reset() {
    setStep("snap");
    setAnalysis(null); setImageUrl(null);
    setOriginalMacros(null);
    clearPhoto();
    setDishName("");
  }

  function pct(a: number, b: number): number {
    if (!b) return a > 0 ? 1 : 0;
    return Math.abs(a - b) / Math.abs(b);
  }

  // ───── Step 1: snap + name ─────
  if (step === "snap") {
    const canSubmit = !!dishName.trim();
    return (
      <div>
        <StepIndicator current={1}/>
        <h1 className="font-display text-3xl font-bold mb-1">Log a meal</h1>
        <p className="text-ink-muted text-sm mb-1">Tell us what you ate and add a photo — AI handles the macros.</p>
        <p className="text-xs text-ink-faint mb-5">
          Logging coffee? <a href="/log/coffee" className="text-pulse font-semibold hover:underline">Use the brew flow →</a>
        </p>

        <div className="bg-surface rounded-2xl border border-line shadow-soft p-4 space-y-4">
          {/* Photo */}
          <div>
            <label className="label">Photo</label>
            {previewUrl ? (
              <div className="relative">
                <img src={previewUrl} className="w-full aspect-[4/3] object-cover rounded-xl"/>
                <button onClick={clearPhoto}
                  className="absolute top-2 right-2 w-8 h-8 grid place-items-center rounded-full bg-black/60 text-white hover:bg-black/80">
                  <X className="w-4 h-4"/>
                </button>
                <button onClick={() => fileInput.current?.click()}
                  className="absolute bottom-2 right-2 btn-ghost text-xs py-1.5">
                  <RefreshCw className="w-3.5 h-3.5"/> Change
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => fileInput.current?.click()}
                className="w-full aspect-[4/3] rounded-xl border-2 border-dashed border-line bg-bg hover:border-pulse/50 hover:bg-pulse-light/30 transition flex flex-col items-center justify-center gap-2 text-ink-muted">
                <div className="w-14 h-14 rounded-2xl bg-pulse-light text-pulse grid place-items-center">
                  <ImagePlus className="w-7 h-7"/>
                </div>
                <div className="font-semibold text-ink">Upload your meal</div>
                <div className="text-xs text-ink-faint">Take a photo or choose from gallery</div>
              </button>
            )}
          </div>

          {/* Dish name (required) */}
          <div>
            <label className="label">What's the dish?</label>
            <input className="input"
              maxLength={200}
              autoComplete="off"
              placeholder="e.g. Chicken Biryani, गोभी की सब्जी, mom's aloo paratha"
              value={dishName}
              onChange={(e) => setDishName(e.target.value)}/>
            <p className="text-[11px] text-ink-faint mt-1.5">
              Hindi, English, or any extra context all work.
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {SUGGESTIONS.slice(0, 6).map((s) => (
                <button key={s} type="button" onClick={() => setDishName(s)}
                  className="pill hover:bg-pulse-light hover:text-pulse transition cursor-pointer">
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && <div className="mt-3 text-sm text-terra bg-terra-light rounded-xl px-3 py-2 border border-terra/20">{error}</div>}

        <button onClick={startAnalyze} disabled={!canSubmit}
          className="btn-amber w-full py-3 mt-4">
          <Sparkles className="w-4 h-4"/> Analyze with AI
        </button>

        <input ref={fileInput} type="file" accept="image/*" className="hidden"
          onChange={(e) => e.target.files?.[0] && selectFile(e.target.files[0])}/>
      </div>
    );
  }

  // ───── Step 2: analyzing ─────
  if (step === "analyzing") {
    return (
      <div>
        <StepIndicator current={2}/>
        <div className="bg-surface rounded-2xl border border-line shadow-soft overflow-hidden">
          {previewUrl && <img src={previewUrl} className="w-full aspect-[4/3] object-cover"/>}
          <div className="p-8 text-center">
            <div className="inline-flex items-center gap-2 pill-forest mb-3">
              <Loader2 className="w-3.5 h-3.5 animate-spin"/> Analyzing
            </div>
            <div className="font-display text-xl font-semibold">{dishName.trim() ? `Estimating macros for "${dishName.trim()}"…` : "Identifying your meal…"}</div>
          </div>
        </div>
      </div>
    );
  }

  // ───── Step 3: confirm ─────
  return (
    <div>
      <StepIndicator current={3}/>
      <h1 className="font-display text-3xl font-bold mb-1">Confirm details</h1>
      <p className="text-ink-muted text-sm mb-4">Edit any macros that look off — your corrections train the model and improve future estimates.</p>

      <div className="bg-surface rounded-2xl border border-line shadow-soft mb-4">
        <div className="overflow-hidden rounded-t-2xl">
          {previewUrl ? (
            <img src={previewUrl} className="w-full aspect-[4/3] object-cover"/>
          ) : (
            <div className="w-full aspect-[4/3] bg-amber-light/40 grid place-items-center">
              <div className="text-center text-amber px-6">
                <Sparkles className="w-8 h-8 mx-auto mb-2"/>
                <div className="font-display font-semibold">No photo logged</div>
                <div className="text-xs text-ink-muted mt-0.5">Macros estimated from the dish name.</div>
              </div>
            </div>
          )}
        </div>
        <div className="p-4 space-y-4">
          <div>
            <label className="label">Meal name</label>
            <input className="input font-semibold" value={analysis?.meal_name || ""}
              onChange={(e) => setAnalysis({ ...analysis!, meal_name: e.target.value })}/>
            {analysis?.confidence && (
              <div className="mt-1.5">
                <span className="pill-forest text-[10px]">AI confidence · {analysis.confidence}</span>
              </div>
            )}
          </div>

          <div>
            <label className="label">Macros</label>
            <div className="grid grid-cols-4 gap-2">
              <NumField label="Cal"     v={analysis?.calories_kcal} c="rgb(var(--amber))" onChange={(v) => setAnalysis({ ...analysis!, calories_kcal: v })}/>
              <NumField label="Protein" v={analysis?.protein_g}     c="rgb(var(--forest))" onChange={(v) => setAnalysis({ ...analysis!, protein_g: v })}/>
              <NumField label="Carbs"   v={analysis?.carbs_g}       c="rgb(var(--terra))" onChange={(v) => setAnalysis({ ...analysis!, carbs_g: v })}/>
              <NumField label="Fat"     v={analysis?.fat_g}         c="rgb(var(--plum))" onChange={(v) => setAnalysis({ ...analysis!, fat_g: v })}/>
            </div>
          </div>

          <div>
            <label className="label">Caption</label>
            <textarea className="input" rows={2} maxLength={300} placeholder="Say something..." value={caption}
              onChange={(e) => setCaption(e.target.value)}/>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Meal type</label>
              <Select
                value={mealType}
                onChange={setMealType}
                placeholder="Choose"
                options={[
                  { value: "", label: "—" },
                  { value: "BREAKFAST", label: "Breakfast" },
                  { value: "LUNCH", label: "Lunch" },
                  { value: "DINNER", label: "Dinner" },
                  { value: "SNACK", label: "Snack" },
                  { value: "DRINK", label: "Drink" },
                  { value: "DESSERT", label: "Dessert" },
                ]}
              />
            </div>
            <div>
              <label className="label">Location</label>
              <input className="input" maxLength={100} placeholder="Home / restaurant" value={location}
                onChange={(e) => setLocation(e.target.value)}/>
            </div>
          </div>

          <div>
            <label className="label">Who can see this?</label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setIsPublic(true)}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  isPublic ? "border-pulse bg-pulse-light/40" : "border-line bg-surface hover:border-ink/20"
                }`}>
                <div className="flex items-center gap-2">
                  <Globe2 className={`w-4 h-4 ${isPublic ? "text-pulse" : "text-ink-muted"}`}/>
                  <span className="font-semibold text-sm">Everyone</span>
                </div>
                <div className="text-[11px] text-ink-faint mt-0.5">Shows in the public feed and on your profile.</div>
              </button>
              <button type="button" onClick={() => setIsPublic(false)}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  !isPublic ? "border-forest bg-forest-light/40" : "border-line bg-surface hover:border-ink/20"
                }`}>
                <div className="flex items-center gap-2">
                  <Lock className={`w-4 h-4 ${!isPublic ? "text-forest" : "text-ink-muted"}`}/>
                  <span className="font-semibold text-sm">Only me</span>
                </div>
                <div className="text-[11px] text-ink-faint mt-0.5">Hidden from feeds and your public profile.</div>
              </button>
            </div>
          </div>

          {isPublic && (
            <div>
              <label className="label">Eating with friends?</label>
              {sharedWith.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {sharedWith.map((f) => (
                    <span key={f.id} className="inline-flex items-center gap-1.5 bg-pulse-light text-pulse rounded-full pl-1 pr-2 py-1 text-xs font-semibold">
                      <Avatar url={f.avatarUrl} name={f.displayName} size="xs"/>
                      {f.displayName}
                      <button type="button" onClick={() => setSharedWith(sharedWith.filter((x) => x.id !== f.id))}
                        className="hover:bg-pulse/20 rounded-full p-0.5">
                        <X className="w-3 h-3"/>
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="relative" ref={friendPickerRef}>
                <input
                  className="input"
                  placeholder="Search by name or @username"
                  value={friendQuery}
                  onFocus={() => setFriendPickerOpen(true)}
                  onChange={(e) => { setFriendQuery(e.target.value); setFriendPickerOpen(true); }}
                />
                {friendPickerOpen && (
                  <div
                    className="absolute z-10 mt-1 left-0 right-0 bg-surface border border-line rounded-xl shadow-soft max-h-72 overflow-y-auto overscroll-contain"
                    style={{ WebkitOverflowScrolling: "touch" }}
                  >
                    {/* People you follow (or filtered subset). */}
                    {followingFiltered.length > 0 && (
                      <>
                        <div className="px-3 pt-2 pb-1 text-[10px] font-bold text-ink-faint uppercase tracking-wider">Following</div>
                        {followingFiltered
                          .filter((p) => !sharedWith.some((s) => s.id === p.id))
                          .map((p) => (
                            <button key={p.id} type="button"
                              onClick={() => {
                                if (sharedWith.length >= 9) return;
                                setSharedWith([...sharedWith, p]);
                                setFriendQuery("");
                                setFriendPickerOpen(false);
                              }}
                              className="w-full px-3 py-2 hover:bg-bg flex items-center gap-2 text-left">
                              <Avatar url={p.avatarUrl} name={p.displayName} size="sm"/>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-semibold truncate">{p.displayName}</div>
                                <div className="text-[11px] text-ink-faint truncate">@{p.username}</div>
                              </div>
                            </button>
                          ))}
                      </>
                    )}

                    {/* Default empty state (no query, nothing followed yet). */}
                    {friendQuery.trim().length < 2 && following.length === 0 && (
                      <div className="px-3 py-3 text-xs text-ink-faint">
                        You don't follow anyone yet. Type 2+ letters to search everyone.
                      </div>
                    )}

                    {/* Global fallback: nobody you follow matches → search all users. */}
                    {shouldGlobalSearch && (
                      <>
                        <div className="px-3 pt-2 pb-1 text-[10px] font-bold text-ink-faint uppercase tracking-wider border-t border-line">
                          Other people
                        </div>
                        {searchingFriends && (
                          <div className="px-3 py-3 text-xs text-ink-faint flex items-center gap-2">
                            <Loader2 className="w-3 h-3 animate-spin"/> Searching…
                          </div>
                        )}
                        {!searchingFriends && globalResults.length === 0 && (
                          <div className="px-3 py-3 text-xs text-ink-faint">No matches.</div>
                        )}
                        {globalResults
                          .filter((p) => !sharedWith.some((s) => s.id === p.id))
                          .map((p) => {
                            const isFollowed = followingIds.has(p.id);
                            return (
                              <div key={p.id} className="w-full px-3 py-2 hover:bg-bg flex items-center gap-2">
                                <button type="button"
                                  onClick={() => {
                                    if (sharedWith.length >= 9) return;
                                    setSharedWith([...sharedWith, p]);
                                    setFriendQuery("");
                                    setFriendPickerOpen(false);
                                  }}
                                  className="flex-1 flex items-center gap-2 text-left min-w-0">
                                  <Avatar url={p.avatarUrl} name={p.displayName} size="sm"/>
                                  <div className="min-w-0 flex-1">
                                    <div className="text-sm font-semibold truncate">{p.displayName}</div>
                                    <div className="text-[11px] text-ink-faint truncate">@{p.username}</div>
                                  </div>
                                </button>
                                {!isFollowed && (
                                  <button type="button"
                                    onClick={(e) => { e.stopPropagation(); followUser(p); }}
                                    disabled={followBusy === p.id}
                                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-pulse text-white hover:bg-pulse/90 disabled:opacity-60 shrink-0">
                                    {followBusy === p.id ? "…" : "Follow"}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                      </>
                    )}
                  </div>
                )}
              </div>
              {sharedWith.length > 0 && analysis && (
                <div className="mt-2 bg-forest-light/40 border border-forest/15 rounded-xl px-3 py-2 text-[11px] text-forest">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Users className="w-3 h-3"/> Splitting between {sharedWith.length + 1} people
                  </div>
                  <div className="mt-0.5 text-ink-muted">
                    Each person gets{" "}
                    <span className="font-bold tabular-nums text-amber">{Math.round(analysis.calories_kcal / (sharedWith.length + 1))}</span> kcal ·{" "}
                    <span className="font-bold tabular-nums text-forest">{Math.round(analysis.protein_g / (sharedWith.length + 1))}g</span> protein
                  </div>
                </div>
              )}
            </div>
          )}

          {isPublic && comps.length > 0 && (
            <div>
              <label className="label">Tag a competition</label>
              <Select
                value={competitionId}
                onChange={setCompetitionId}
                placeholder="No competition"
                options={[
                  { value: "", label: "No competition" },
                  ...comps.map((c) => ({ value: c.id, label: c.title, hint: c.type })),
                ]}
              />
            </div>
          )}
        </div>
      </div>

      {error && <div className="text-sm text-terra bg-terra-light rounded-xl px-3 py-2 border border-terra/20 mb-3">{error}</div>}

      <div className="flex gap-2">
        <button onClick={reset} className="btn-ghost">
          <RefreshCw className="w-4 h-4"/> Restart
        </button>
        <button onClick={post} disabled={posting} className="btn-amber flex-1">
          {posting ? <><Loader2 className="w-4 h-4 animate-spin"/> Posting…</> : <><Sparkles className="w-4 h-4"/> Post meal</>}
        </button>
      </div>
    </div>
  );
}

function StepIndicator({ current }: { current: 1 | 2 | 3 }) {
  const steps = [
    { n: 1, label: "Snap" },
    { n: 2, label: "Analyze" },
    { n: 3, label: "Post" },
  ];
  return (
    <div className="flex items-center gap-2 mb-5">
      {steps.map((s, i) => {
        const isDone = current > s.n;
        const isActive = current === s.n;
        return (
          <div key={s.n} className="flex items-center flex-1">
            <div className={`flex items-center gap-2 ${i > 0 ? "" : ""}`}>
              <div className={`w-7 h-7 rounded-full grid place-items-center text-xs font-bold transition ${
                isDone ? "bg-forest text-white" : isActive ? "bg-pulse text-white" : "bg-bg text-ink-faint"
              }`}>
                {isDone ? "✓" : s.n}
              </div>
              <span className={`text-xs font-semibold ${isActive ? "text-ink" : "text-ink-faint"}`}>
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={`flex-1 h-[2px] mx-2 rounded ${current > s.n ? "bg-forest" : "bg-line"}`}/>
            )}
          </div>
        );
      })}
    </div>
  );
}

function NumField({ label, v, c, onChange }: { label: string; v?: number; c: string; onChange: (v: number) => void }) {
  // Track the raw text locally so users can fully clear the field instead of
  // fighting a stuck "0". We only sync the numeric value upward when the text parses.
  const [text, setText] = useState<string>(v != null ? String(v) : "");

  // If the parent value changes (e.g. fresh AI analysis), reflect it.
  useEffect(() => {
    setText(v != null ? String(v) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);

  return (
    <label className="block">
      <div className="text-[10px] text-ink-faint text-center uppercase font-semibold mb-1">{label}</div>
      <input
        type="text"
        inputMode="decimal"
        className="w-full px-2 py-2 rounded-xl border border-line bg-bg text-center font-bold text-base outline-none focus:border-ink/30 focus:ring-2 focus:ring-pulse/20"
        style={{ color: c }}
        value={text}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const next = e.target.value;
          // Allow only digits + a single dot.
          if (next !== "" && !/^\d*\.?\d*$/.test(next)) return;
          setText(next);
          if (next === "" || next === ".") onChange(0);
          else {
            const n = Number(next);
            if (!Number.isNaN(n)) onChange(n);
          }
        }}
        onBlur={() => {
          // Normalize on blur so we don't leave the field with "" or "1.".
          if (text === "" || text === ".") { setText("0"); onChange(0); }
          else if (text.endsWith(".")) setText(text.slice(0, -1));
        }}
      />
    </label>
  );
}
