"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { GoogleButton } from "@/components/GoogleButton";

const ERROR_MESSAGES: Record<string, string> = {
  google_not_configured: "Google sign-in isn't set up. Use email and password.",
  google_state_expired: "That sign-in attempt expired. Try again.",
  google_email_not_verified: "Your Google email isn't verified.",
  google_no_email: "We couldn't read an email from your Google account.",
  google_token_exchange_failed: "Google rejected our request. Try again.",
  google_userinfo_failed: "Couldn't fetch your Google profile. Try again.",
};

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const oauthError = searchParams.get("error");

  const [form, setForm] = useState({ emailOrUsername: "", password: "" });
  const [error, setError] = useState<string | null>(
    oauthError ? (ERROR_MESSAGES[oauthError] || "Sign-in failed. Try again.") : null
  );
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error === "rate_limited"
          ? "Too many attempts. Try again in a minute."
          : "Wrong email/username or password");
        return;
      }
      router.push("/feed"); router.refresh();
    } finally { setLoading(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h1 className="font-display text-3xl font-bold">Welcome back</h1>
        <p className="text-sm text-ink-muted mt-1">Sign in to keep your streak alive.</p>
      </div>

      <GoogleButton label="Sign in with Google"/>

      <div className="flex items-center gap-3 text-[11px] text-ink-faint uppercase font-semibold tracking-wider">
        <div className="flex-1 h-px bg-line"/> or <div className="flex-1 h-px bg-line"/>
      </div>

      <div>
        <label className="label">Email or username</label>
        <input className="input" required value={form.emailOrUsername}
          onChange={(e) => setForm({ ...form, emailOrUsername: e.target.value })}/>
      </div>
      <div>
        <label className="label">Password</label>
        <input className="input" type="password" required value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}/>
      </div>

      {error && <div className="text-sm text-terra bg-terra-light border border-terra/20 rounded-xl px-3 py-2">{error}</div>}

      <button className="btn-primary w-full py-3" disabled={loading}>
        {loading ? "Signing in…" : "Sign in →"}
      </button>
      <div className="text-xs text-center text-ink-faint">
        Try <span className="font-semibold text-ink">alice</span> · <span className="font-semibold text-ink">password123</span> for the demo
      </div>
      <div className="text-sm text-center text-ink-muted">
        New here? <Link className="text-amber font-semibold" href="/signup">Create an account</Link>
      </div>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginInner/>
    </Suspense>
  );
}
