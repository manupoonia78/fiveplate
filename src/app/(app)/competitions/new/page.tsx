"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Select } from "@/components/Select";
import { BackButton } from "@/components/BackButton";

export default function NewCompetitionPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    title: "", description: "", type: "PROTEIN", scope: "PUBLIC", city: "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
    rules: "", targetMetric: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setLoading(true);
    try {
      const res = await fetch("/api/competitions", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          targetMetric: form.targetMetric ? Number(form.targetMetric) : undefined,
          city: form.scope === "CITY" ? form.city : undefined,
          startDate: new Date(form.startDate).toISOString(),
          endDate: new Date(form.endDate).toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed"); return; }
      // replace (not push) so hitting Back from the detail page goes to
      // /competitions, not back into this form.
      router.replace(`/competitions/${data.competition.id}`);
    } finally { setLoading(false); }
  }

  return (
    <div>
      <BackButton fallback="/competitions"/>
      <h1 className="font-display text-3xl font-bold mb-1">New competition</h1>
      <p className="text-ink-muted text-sm mb-5">Beer marathons, protein goals, anything.</p>

      <form onSubmit={submit} className="space-y-4">
        <div className="bg-surface rounded-2xl border border-line shadow-soft p-4 space-y-4">
          <div>
            <label className="label">Title</label>
            <input className="input" required maxLength={100} value={form.title}
              placeholder="Bangalore Beer Week"
              onChange={(e) => setForm({ ...form, title: e.target.value })}/>
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="input" rows={3} maxLength={500} value={form.description}
              placeholder="Most calories logged this weekend in Bangalore."
              onChange={(e) => setForm({ ...form, description: e.target.value })}/>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Type</label>
              <Select
                value={form.type}
                onChange={(v) => setForm({ ...form, type: v })}
                options={[
                  { value: "CALORIES",      label: "Most calories",  hint: "SUM(kcal)" },
                  { value: "PROTEIN",       label: "Most protein",   hint: "SUM(protein g)" },
                  { value: "CARBS",         label: "Most carbs",     hint: "SUM(carbs g)" },
                  { value: "FAT",           label: "Most fat",       hint: "SUM(fat g)" },
                  { value: "MEAL_COUNT",    label: "Most meals",     hint: "COUNT(meals)" },
                  { value: "CUSTOM_METRIC", label: "Custom" },
                ]}
              />
            </div>
            <div>
              <label className="label">Scope</label>
              <Select
                value={form.scope}
                onChange={(v) => setForm({ ...form, scope: v })}
                options={[
                  { value: "PUBLIC",  label: "Public",     hint: "Anyone can join" },
                  { value: "CITY",    label: "City",       hint: "Filter by city" },
                  { value: "FRIENDS", label: "Friends",    hint: "Followers only" },
                  { value: "INVITED", label: "Invite-only" },
                ]}
              />
            </div>
          </div>
          {form.scope === "CITY" && (
            <div>
              <label className="label">City</label>
              <input className="input" required value={form.city} placeholder="Bangalore"
                onChange={(e) => setForm({ ...form, city: e.target.value })}/>
            </div>
          )}
        </div>

        <div className="bg-surface rounded-2xl border border-line shadow-soft p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Start</label>
              <input className="input" type="date" required value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}/>
            </div>
            <div>
              <label className="label">End</label>
              <input className="input" type="date" required value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}/>
            </div>
          </div>
          <div>
            <label className="label">Target metric (optional)</label>
            <input className="input" type="number" placeholder="150"
              value={form.targetMetric}
              onChange={(e) => setForm({ ...form, targetMetric: e.target.value })}/>
          </div>
          <div>
            <label className="label">Rules</label>
            <textarea className="input" rows={3} maxLength={1000} value={form.rules}
              placeholder="Tag every meal. No mock entries."
              onChange={(e) => setForm({ ...form, rules: e.target.value })}/>
          </div>
        </div>

        {error && <div className="text-sm text-terra bg-terra-light rounded-xl px-3 py-2 border border-terra/20">{error}</div>}
        <button className="btn-amber w-full py-3" disabled={loading}>
          {loading ? "Creating…" : "Create competition →"}
        </button>
      </form>
    </div>
  );
}
