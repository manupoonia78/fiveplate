import Link from "next/link";
import { Camera, Droplets, Radar, Watch } from "lucide-react";
import { Logo } from "@/components/Logo";

const POINTS = [
  { icon: Camera, text: "Every meal becomes a data point — macros read straight off a photo" },
  { icon: Watch, text: "Sleep, calorie burn and heart rate stream in from Apple Health" },
  { icon: Droplets, text: "Blood panels decoded — every marker tracked against its optimal range" },
  { icon: Radar, text: "One model connects it all and flags what's drifting before your next panel" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen grid md:grid-cols-2 bg-bg">
      {/* Marketing panel. Deliberately a constant graphite slab in both themes —
          the console identity must not invert. */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#0B0F12] p-10 text-white md:flex">
        <div
          aria-hidden
          className="absolute left-1/2 top-[-140px] h-[520px] w-[520px] -translate-x-1/2 rounded-full opacity-20 blur-3xl"
          style={{ background: "radial-gradient(circle, #34D399 0%, #22D3EE 45%, transparent 70%)" }}
        />

        <Link href="/" className="relative flex items-center gap-2.5 font-display text-2xl font-bold">
          <Logo size={36} />
          fiveplate
        </Link>

        <div className="relative">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-emerald-300/70">
            Predictive health platform
          </p>
          <h2 className="mt-4 font-display text-[2.6rem] font-semibold leading-[1.08]">
            A live feed
            <br />
            of <span className="bg-gradient-to-r from-emerald-300 to-cyan-300 bg-clip-text text-transparent">your body.</span>
          </h2>

          <ul className="mt-8 space-y-3.5">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-start gap-3 text-sm leading-relaxed text-white/70">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/10">
                  <p.icon className="h-3.5 w-3.5 text-emerald-300" />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-4 text-xs text-white/40">
          <span>© {new Date().getFullYear()} fiveplate</span>
          <Link href="/privacy" className="transition hover:text-white/70">Privacy</Link>
          <Link href="/terms" className="transition hover:text-white/70">Terms</Link>
          <Link href="/support" className="transition hover:text-white/70">Support</Link>
        </div>
      </div>

      <div className="grid place-items-center p-6">
        <div className="w-full max-w-sm py-8">
          {/* Small-screen brand mark — the panel above is hidden there. */}
          <Link href="/" className="mb-8 flex items-center justify-center gap-2 font-display text-2xl font-bold md:hidden">
            <Logo size={36} />
            fiveplate
          </Link>
          {children}
        </div>
      </div>
    </main>
  );
}
