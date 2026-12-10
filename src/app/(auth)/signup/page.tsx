"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { GoogleButton } from "@/components/GoogleButton";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", username: "", displayName: "", password: "", city: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          data.error === "user_exists"
            ? "That email or username is already taken."
            : data.error === "validation"
              ? "Check your details — username is letters, numbers and underscores only, and the password needs 8+ characters."
              : "Something went wrong. Please try again.",
        );
        return;
      }
      router.push("/feed");
      router.refresh();
    } catch {
      setError("Network error — check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">Start your body&apos;s feed</h1>
        <p className="mt-1.5 text-sm text-ink-muted">Free to start. Your first log takes a minute — the model starts learning immediately.</p>
      </div>

      <GoogleButton label="Sign up with Google" />

      <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
        <div className="h-px flex-1 bg-line" /> or <div className="h-px flex-1 bg-line" />
      </div>

      <div className="space-y-4">
        <Field label="Email">
          <input className="input" type="email" required autoComplete="email"
            placeholder="you@example.com" value={form.email} onChange={set("email")} />
        </Field>

        <Field label="Username">
          <input className="input" required minLength={3} maxLength={30} pattern="[a-zA-Z0-9_]+"
            autoComplete="username" placeholder="yourname" value={form.username} onChange={set("username")} />
          <p className="mt-1.5 text-xs text-ink-faint">Letters, numbers and underscores. This is your @handle.</p>
        </Field>

        <Field label="Password">
          <div className="relative">
            <input className="input pr-11" type={showPw ? "text" : "password"} required minLength={8}
              autoComplete="new-password" placeholder="At least 8 characters"
              value={form.password} onChange={set("password")} />
            <button type="button" onClick={() => setShowPw((s) => !s)}
              aria-label={showPw ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint transition hover:text-ink">
              {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>

        <Field label="Display name" optional>
          <input className="input" maxLength={60} autoComplete="name"
            placeholder="Defaults to your username" value={form.displayName} onChange={set("displayName")} />
        </Field>

        <Field label="City" optional>
          <input className="input" placeholder="Bangalore" autoComplete="address-level2"
            value={form.city} onChange={set("city")} />
          <p className="mt-1.5 text-xs text-ink-faint">Used to enter city-wide competitions.</p>
        </Field>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-terra/25 bg-terra-light px-3.5 py-2.5 text-sm text-terra">
          {error}
        </div>
      )}

      <button className="btn-amber w-full py-3.5 text-base" disabled={loading}>
        {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating your account…</>
                 : <>Create account <ArrowRight className="h-4 w-4" /></>}
      </button>

      <p className="text-center text-xs leading-relaxed text-ink-faint">
        By signing up you agree to our{" "}
        <Link href="/terms" className="font-medium text-ink-muted underline underline-offset-2">Terms</Link> and{" "}
        <Link href="/privacy" className="font-medium text-ink-muted underline underline-offset-2">Privacy Policy</Link>.
      </p>

      <div className="text-center text-sm text-ink-muted">
        Already have an account?{" "}
        <Link className="font-semibold text-pulse hover:underline" href="/login">Sign in</Link>
      </div>
    </form>
  );
}

function Field({ label, optional, children }: { label: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="label flex items-center gap-2">
        {label}
        {optional && <span className="font-normal normal-case tracking-normal text-ink-faint">optional</span>}
      </label>
      {children}
    </div>
  );
}
