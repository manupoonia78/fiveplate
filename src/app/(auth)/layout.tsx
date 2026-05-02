import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen grid md:grid-cols-2 bg-bg">
      <div className="hidden md:flex flex-col justify-between p-10 text-white bg-ink relative overflow-hidden">
        <div aria-hidden className="absolute top-[-100px] left-1/2 -translate-x-1/2 w-[500px] h-[500px] rounded-full opacity-20 blur-3xl"
          style={{ background: "radial-gradient(circle, #BA7517 0%, #993C1D 40%, transparent 70%)" }}/>
        <Link href="/" className="font-display text-2xl flex items-center gap-2 relative">
          <span>🍽️</span> fiveplate
        </Link>
        <div className="relative">
          <h2 className="font-display text-4xl font-semibold leading-tight">
            Snap your meal.<br/>
            <span className="text-amber">Hit your macros.</span><br/>
            <span className="italic">Beat your friends.</span>
          </h2>
          <p className="mt-5 text-white/60 max-w-md">
            AI-powered nutrition. Streaks, follows, and city-wide competitions.
          </p>
        </div>
        <div className="text-xs text-white/40 relative">© {new Date().getFullYear()} fiveplate</div>
      </div>
      <div className="grid place-items-center p-6">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </main>
  );
}
