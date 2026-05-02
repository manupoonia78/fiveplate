"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GoogleButton } from "@/components/GoogleButton";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", username: "", displayName: "", password: "", city: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error === "user_exists" ? "Email or username taken" : data.error || "Signup failed");
        return;
      }
      router.push("/feed"); router.refresh();
    } finally { setLoading(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h1 className="font-display text-3xl font-bold">Create account</h1>
        <p className="text-sm text-ink-muted mt-1">Start logging meals and competing today.</p>
      </div>

      <GoogleButton label="Sign up with Google"/>

      <div className="flex items-center gap-3 text-[11px] text-ink-faint uppercase font-semibold tracking-wider">
        <div className="flex-1 h-px bg-line"/> or <div className="flex-1 h-px bg-line"/>
      </div>

      <div>
        <label className="label">Email</label>
        <input className="input" type="email" required value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}/>
      </div>
      <div>
        <label className="label">Username</label>
        <input className="input" required minLength={3} maxLength={30} pattern="[a-zA-Z0-9_]+"
          value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })}/>
      </div>
      <div>
        <label className="label">Display name</label>
        <input className="input" maxLength={60} value={form.displayName}
          onChange={(e) => setForm({ ...form, displayName: e.target.value })}/>
      </div>
      <div>
        <label className="label">City <span className="font-normal normal-case text-ink-faint">(for city competitions)</span></label>
        <input className="input" placeholder="Bangalore" value={form.city}
          onChange={(e) => setForm({ ...form, city: e.target.value })}/>
      </div>
      <div>
        <label className="label">Password</label>
        <input className="input" type="password" required minLength={8} value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}/>
      </div>

      {error && <div className="text-sm text-terra bg-terra-light border border-terra/20 rounded-xl px-3 py-2">{error}</div>}

      <button className="btn-primary w-full py-3" disabled={loading}>
        {loading ? "Creating…" : "Create account →"}
      </button>
      <div className="text-sm text-center text-ink-muted">
        Already have an account? <Link className="text-amber font-semibold" href="/login">Sign in</Link>
      </div>
    </form>
  );
}
