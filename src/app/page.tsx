import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";

const mockFeed = [
  { user: "Priya R.", avatar: "👩", time: "12 min ago", meal: "Dal Makhani + Jeera Rice", note: "Home-cooked comfort 🫕 Hit my protein goal today!", calories: 520, protein: 22, carbs: 68, fat: 14, tag: "Lunch", streak: 18, likes: 34 },
  { user: "Arjun S.", avatar: "👨", time: "38 min ago", meal: "Chicken Tikka Bowl", note: "High protein, low carb — prepped in 20 mins", calories: 480, protein: 41, carbs: 22, fat: 18, tag: "Dinner", streak: 31, likes: 47 },
  { user: "Meera K.", avatar: "🧑", time: "1 hr ago", meal: "Masala Oats + Boiled Eggs", note: "Quick breakfast before the gym 💪", calories: 310, protein: 18, carbs: 34, fat: 9, tag: "Breakfast", streak: 24, likes: 19 },
];

const leaderboard = [
  { rank: 1, medal: "🥇", name: "Arjun S.", cals: 2840, protein: 142, streak: 31 },
  { rank: 2, medal: "🥈", name: "Meera K.", cals: 2610, protein: 128, streak: 24 },
  { rank: 3, medal: "🥉", name: "Priya R.", cals: 2490, protein: 118, streak: 18 },
  { rank: 4, medal: "4",  name: "You",      cals: 2310, protein: 104, streak: 12, isYou: true },
];

export default async function Landing() {
  const user = await getCurrentUser();
  if (user) redirect("/feed");

  return (
    <div className="min-h-screen flex flex-col bg-bg">
      {/* Hero */}
      <section className="relative overflow-hidden bg-ink min-h-[92vh] flex flex-col items-center justify-center px-6 py-20">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden select-none">
          {[
            { e: "🍛", top: "8%",  left: "6%",  size: "2.4rem", o: 0.18, r: "-12deg" },
            { e: "🥗", top: "14%", left: "82%", size: "2rem",   o: 0.15, r: "8deg" },
            { e: "🍜", top: "72%", left: "4%",  size: "2.8rem", o: 0.14, r: "20deg" },
            { e: "🥙", top: "78%", left: "88%", size: "2rem",   o: 0.15, r: "-6deg" },
            { e: "🍱", top: "50%", left: "91%", size: "1.8rem", o: 0.12, r: "14deg" },
            { e: "🥘", top: "42%", left: "3%",  size: "2rem",   o: 0.13, r: "-8deg" },
            { e: "🫕", top: "28%", left: "76%", size: "1.6rem", o: 0.11, r: "18deg" },
            { e: "☕", top: "62%", left: "72%", size: "2rem",   o: 0.12, r: "-14deg" },
            { e: "🥐", top: "88%", left: "38%", size: "1.8rem", o: 0.14, r: "10deg" },
            { e: "🍳", top: "22%", left: "18%", size: "1.6rem", o: 0.10, r: "-5deg" },
          ].map((s, i) => (
            <span key={i} className="absolute"
              style={{ top: s.top, left: s.left, fontSize: s.size, opacity: s.o, transform: `rotate(${s.r})` }}>{s.e}</span>
          ))}
        </div>
        <div aria-hidden className="pointer-events-none absolute top-[-100px] left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full opacity-20 blur-3xl"
          style={{ background: "radial-gradient(circle, #BA7517 0%, #993C1D 40%, transparent 70%)" }} />

        <div className="relative z-10 text-center max-w-lg mx-auto">
          <div className="mb-8 flex items-center justify-center gap-3">
            <span className="text-3xl">🍽️</span>
            <h1 className="font-display text-4xl font-bold tracking-tight text-white">fiveplate</h1>
          </div>
          <h2 className="font-display text-3xl sm:text-[2.6rem] font-semibold leading-[1.08] text-white mb-5">
            Snap your meal. <span className="text-amber">Hit your macros.</span> <span className="italic">Beat your friends.</span>
          </h2>
          <p className="text-white/60 text-lg leading-relaxed mb-10 max-w-sm mx-auto">
            AI fills your calories and macros from a single photo. Then share, streak, and compete city-wide.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full px-8 py-3.5 text-sm font-semibold text-ink bg-bg hover:opacity-90 active:scale-95 transition">
              Start logging free →
            </Link>
            <Link href="/login" className="inline-flex items-center justify-center gap-2 rounded-full border border-white/20 px-8 py-3.5 text-sm font-semibold text-white hover:bg-white/10 active:scale-95 transition">
              Sign in
            </Link>
          </div>
        </div>
      </section>

      {/* Stats strip */}
      <section className="bg-white border-y border-line">
        <div className="max-w-lg mx-auto px-6 py-5 flex items-center justify-between gap-4 text-center">
          {[
            { stat: "AI",  label: "macro analysis" },
            { stat: "∞",   label: "meal streak" },
            { stat: "₹0",  label: "to start" },
          ].map(({ stat, label }) => (
            <div key={label} className="flex-1">
              <p className="font-display text-2xl font-bold">{stat}</p>
              <p className="text-xs text-ink-muted font-medium mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="py-16 px-6">
        <div className="max-w-lg mx-auto">
          <h3 className="font-display text-2xl font-semibold mb-2 text-center">As simple as eating</h3>
          <p className="text-ink-muted text-center text-sm mb-10">Three steps. No manual calorie counting.</p>
          <div className="grid gap-4">
            {[
              { step: "01", icon: "📸", title: "Snap your meal", desc: "Take a photo of anything — dal, salad, biryani, coffee. Our AI recognises it instantly.", accent: "#BA7517", bg: "#FAEEDA" },
              { step: "02", icon: "🤖", title: "AI fills your macros", desc: "Gemini estimates calories, protein, carbs, fat. Review and adjust if needed.", accent: "#0F6E56", bg: "#E1F5EE" },
              { step: "03", icon: "🏆", title: "Compete with friends", desc: "Tag a competition, climb the leaderboard. City-wide challenges, weekly resets.", accent: "#993C1D", bg: "#FAECE7" },
            ].map((f) => (
              <div key={f.step} className="flex items-start gap-4 bg-white rounded-2xl p-5 border border-line shadow-soft">
                <div className="flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center text-2xl" style={{ background: f.bg }}>{f.icon}</div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-bold text-ink-faint tracking-widest">{f.step}</span>
                    <h4 className="font-semibold text-base" style={{ color: f.accent }}>{f.title}</h4>
                  </div>
                  <p className="text-sm text-ink-muted leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live feed preview */}
      <section className="py-16 px-6 bg-white border-t border-line">
        <div className="max-w-lg mx-auto">
          <h3 className="font-display text-2xl font-semibold mb-2 text-center">Your friends&apos; meals, live</h3>
          <p className="text-ink-muted text-center text-sm mb-8">Every log shows real macros — not just a photo.</p>
          <div className="space-y-4">
            {mockFeed.map((m, i) => (
              <div key={i} className="bg-white rounded-2xl p-4 border border-line shadow-soft space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-amber-light flex items-center justify-center text-lg">{m.avatar}</div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm">{m.user}</p>
                    <p className="text-xs text-ink-muted">{m.time}</p>
                  </div>
                  <span className="pill-amber">🔥 {m.streak}d</span>
                </div>
                <div>
                  <p className="font-semibold text-sm">{m.meal}</p>
                  <p className="text-xs text-ink-muted mt-0.5">{m.note}</p>
                </div>
                <div className="flex items-center justify-between bg-bg rounded-xl px-3 py-2">
                  <Macro label="Cal" v={m.calories} c="#BA7517"/>
                  <Sep/>
                  <Macro label="Protein" v={`${m.protein}g`} c="#0F6E56"/>
                  <Sep/>
                  <Macro label="Carbs" v={`${m.carbs}g`} c="#BA7517"/>
                  <Sep/>
                  <Macro label="Fat" v={`${m.fat}g`} c="#993C1D"/>
                  <Sep/>
                  <span className="text-[10px] font-semibold text-ink-muted bg-white rounded-full px-2 py-0.5 border border-line">{m.tag}</span>
                </div>
                <div className="flex items-center gap-1 text-xs text-ink-muted"><span>❤️</span><span>{m.likes} likes</span></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Leaderboard preview */}
      <section className="py-16 px-6 bg-bg">
        <div className="max-w-lg mx-auto">
          <h3 className="font-display text-2xl font-semibold mb-2 text-center">Weekly macro leaderboard</h3>
          <p className="text-ink-muted text-center text-sm mb-8">See how your numbers stack up against friends.</p>
          <div className="bg-white rounded-2xl border border-line overflow-hidden shadow-soft">
            <div className="flex border-b border-line">
              {["Calories", "Protein"].map((tab, i) => (
                <div key={tab} className={`flex-1 py-2.5 text-center text-xs font-semibold ${i === 0 ? "text-amber border-b-2 border-amber" : "text-ink-muted"}`}>{tab}</div>
              ))}
            </div>
            {leaderboard.map((row) => (
              <div key={row.rank} className={`flex items-center gap-3 px-4 py-3 border-b border-line last:border-0 ${row.isYou ? "bg-amber-light/50" : ""}`}>
                <span className="w-6 text-center text-base">{row.medal.length === 1 ? `#${row.medal}` : row.medal}</span>
                <div className="flex-1">
                  <p className={`text-sm font-semibold ${row.isYou ? "text-amber" : ""}`}>{row.name}{row.isYou && " (you)"}</p>
                  <p className="text-xs text-ink-muted">{row.protein}g protein · 🔥 {row.streak}d</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold">{row.cals.toLocaleString()}</p>
                  <p className="text-[10px] text-ink-faint">kcal</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA banner */}
      <section className="py-20 px-6 text-center bg-ink">
        <div className="max-w-sm mx-auto">
          <p className="text-white/60 text-sm font-medium uppercase tracking-widest mb-4">Free to start</p>
          <h3 className="font-display text-3xl font-bold text-white mb-4">Log your first meal today</h3>
          <p className="text-ink-muted text-sm mb-8">AI-powered macro tracking. Real friends. Real competition.</p>
          <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full px-8 py-4 text-sm font-semibold text-ink bg-bg hover:opacity-90 active:scale-95 transition">
            Create your free account →
          </Link>
        </div>
      </section>

      <footer className="bg-ink border-t border-white/10 py-8 px-6">
        <div className="max-w-lg mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xl">🍽️</span>
            <span className="font-display font-semibold text-white text-lg">fiveplate</span>
          </div>
          <p className="text-xs text-ink-muted">© {new Date().getFullYear()} fiveplate</p>
        </div>
      </footer>
    </div>
  );
}

function Macro({ label, v, c }: { label: string; v: string | number; c: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-xs font-bold" style={{ color: c }}>{v}</span>
      <span className="text-[9px] text-ink-faint uppercase font-medium">{label}</span>
    </div>
  );
}
function Sep() { return <div className="w-px h-5 bg-line"/>; }
