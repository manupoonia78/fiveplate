"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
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
  const [showPw, setShowPw] = useState(false);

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
        <p className="text-sm text-ink-muted mt-1">Your feed kept running. Sign in to catch up.</p>
      </div>

      <GoogleButton label="Sign in with Google"/>

      <div className="flex items-center gap-3 text-[11px] text-ink-faint uppercase font-semibold tracking-wider">
        <div className="flex-1 h-px bg-line"/> or <div className="flex-1 h-px bg-line"/>
      </div>

      <div>
        <label className="label">Email or username</label>
        <input className="input" required autoComplete="username" placeholder="you@example.com"
          value={form.emailOrUsername}
          onChange={(e) => setForm({ ...form, emailOrUsername: e.target.value })}/>
      </div>
      <div>
        <label className="label">Password</label>
        <div className="relative">
          <input className="input pr-11" type={showPw ? "text" : "password"} required
            autoComplete="current-password" value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}/>
          <button type="button" onClick={() => setShowPw((s) => !s)}
            aria-label={showPw ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint transition hover:text-ink">
            {showPw ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-terra/25 bg-terra-light px-3.5 py-2.5 text-sm text-terra">
          {error}
        </div>
      )}

      <button className="btn-amber w-full py-3.5 text-base" disabled={loading}>
        {loading ? <><Loader2 className="h-4 w-4 animate-spin"/> Signing in…</>
                 : <>Sign in <ArrowRight className="h-4 w-4"/></>}
      </button>
      <div className="text-sm text-center text-ink-muted">
        New here? <Link className="text-pulse font-semibold" href="/signup">Start your feed</Link>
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
