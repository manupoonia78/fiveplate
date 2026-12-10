import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity, ArrowRight, Bot, Camera, Check, Droplets, FileText, Flame,
  HeartPulse, LineChart, Lock, Moon, Radar, Rss, Sparkles, Stethoscope,
  TrendingUp, Trophy, Utensils, Watch, Workflow,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BodyConsole } from "@/components/landing/BodyConsole";

export default async function Landing() {
  const user = await getCurrentUser();
  if (user) redirect("/feed");

  return (
    <div className="min-h-screen bg-bg">
      <Header />
      <main>
        <Hero />
        <SignalMarquee />
        <TheModel />
        <Agents />
        <DataBento />
        <Foresight />
        <Adherence />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}

/* ─────────────────────────── header ─────────────────────────── */

function Header() {
  const links = [
    { href: "#model", label: "The model" },
    { href: "#agents", label: "Agents" },
    { href: "#data", label: "Your data" },
    { href: "#foresight", label: "Foresight" },
    { href: "#faq", label: "FAQ" },
  ];
  return (
    <header className="sticky top-0 z-50 border-b border-line glass">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo size={32} />
          <span className="font-display text-xl font-bold tracking-tight">fiveplate</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-full px-3.5 py-2 text-sm font-medium text-ink-muted transition hover:bg-elevated hover:text-ink"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/login" className="hidden rounded-full px-3.5 py-2 text-sm font-semibold text-ink-muted transition hover:text-ink sm:block">
            Sign in
          </Link>
          <Link href="/signup" className="btn-pulse px-5 py-2.5">
            Start your feed
          </Link>
        </div>
      </div>
    </header>
  );
}

/* ──────────────────────────── hero ──────────────────────────── */

function Hero() {
  return (
    <section className="relative overflow-hidden px-5 pb-20 pt-14 sm:pt-20">
      {/* Signal mesh backdrop */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div
          className="absolute -top-40 left-1/2 h-[640px] w-[880px] -translate-x-1/2 rounded-full opacity-[.16] blur-3xl"
          style={{ background: "radial-gradient(circle, rgb(var(--pulse)) 0%, rgb(var(--pulse-2)) 45%, transparent 70%)" }}
        />
        <div
          className="absolute -right-40 top-64 h-[420px] w-[420px] rounded-full opacity-[.12] blur-3xl"
          style={{ background: "radial-gradient(circle, rgb(var(--plum)), transparent 70%)" }}
        />
        {/* Faint grid — the console reads as instrumentation, not decoration */}
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              "linear-gradient(rgb(var(--ink)) 1px, transparent 1px), linear-gradient(90deg, rgb(var(--ink)) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage: "radial-gradient(ellipse 80% 55% at 50% 0%, #000 40%, transparent 100%)",
            WebkitMaskImage: "radial-gradient(ellipse 80% 55% at 50% 0%, #000 40%, transparent 100%)",
          }}
        />
      </div>

      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
        {/* Copy */}
        <div className="animate-fade-up text-center lg:text-left">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink-muted shadow-soft">
            <Radar className="h-3.5 w-3.5 text-pulse" />
            Predictive health platform
          </span>

          <h1 className="mt-6 font-display text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-[4rem]">
            A live feed
            <br />
            of <span className="text-gradient-pulse">your body.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-md text-lg leading-relaxed text-ink-muted lg:mx-0">
            Every meal you eat, every night you sleep, every blood panel you get —
            flowing into one continuously updating model of you, maintained by a
            team of AI agents. fiveplate connects what you consume to what your
            labs say, and flags what&apos;s coming
            <em className="text-ink"> before it arrives</em>.
          </p>

          <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <Link href="/signup" className="btn-pulse group px-7 py-3.5 text-base">
              Start your body&apos;s feed
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link href="/login" className="btn-ghost px-7 py-3.5 text-base">
              I already have an account
            </Link>
          </div>

          <ul className="mt-7 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-ink-muted lg:justify-start">
            {["Free to start", "Your data stays yours", "Works with Apple Health"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-pulse" strokeWidth={2.5} />
                {t}
              </li>
            ))}
          </ul>
        </div>

        {/* Product */}
        <div className="animate-fade-up [animation-delay:150ms]">
          <BodyConsole />
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────── signal marquee ─────────────────────── */

const SIGNALS = [
  "LDL cholesterol", "Sleep debt", "Protein intake", "HDL", "Resting heart rate",
  "Fiber", "HbA1c", "Calorie burn", "Triglycerides", "HRV", "Hemoglobin",
  "Sodium", "Vitamin D", "Active minutes", "Fasting glucose", "Caffeine",
  "Iron", "Deep sleep", "Sugar", "Steps",
];

function SignalMarquee() {
  return (
    <section aria-label="Signals fiveplate tracks" className="border-y border-line bg-surface py-5">
      <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
        <div className="flex w-max animate-marquee gap-3">
          {[...SIGNALS, ...SIGNALS].map((s, i) => (
            <span
              key={i}
              className="whitespace-nowrap rounded-full border border-line bg-bg px-4 py-1.5 font-mono text-xs font-medium text-ink-muted"
            >
              {s}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-4 text-center text-xs font-medium uppercase tracking-widest text-ink-faint">
        Every signal your body emits, in one model
      </p>
    </section>
  );
}

/* ──────────────────────── the model ─────────────────────────── */

function TheModel() {
  const steps = [
    {
      n: "01", icon: Camera, title: "Log what you eat",
      body: "Point your camera at any plate — AI names the dish and fills in calories, protein, carbs, fat and fiber against a real serving. Every meal becomes a data point, not a chore.",
      tone: "pulse" as const,
    },
    {
      n: "02", icon: Watch, title: "Connect your wearable",
      body: "Sleep, calorie burn, steps, heart rate — pulled from Apple Health or whatever device you wear. The model sees your output, not just your input.",
      tone: "plum" as const,
    },
    {
      n: "03", icon: Droplets, title: "Upload your bloodwork",
      body: "Drop in your quarterly panel — lipid profile, HbA1c, hemoglobin, vitamins. fiveplate parses it, tracks every marker against its optimal range, and remembers your history.",
      tone: "terra" as const,
    },
    {
      n: "04", icon: Radar, title: "The model watches",
      body: "This is the point of all of it. Patterns across meals, sleep and labs become forecasts: what's drifting, why, and what to change before it shows up in your next report.",
      tone: "amber" as const,
    },
  ];

  const tones = {
    pulse: "bg-pulse-light text-pulse",
    amber: "bg-amber-light text-amber",
    terra: "bg-terra-light text-terra",
    plum: "bg-plum-light text-plum",
  };

  return (
    <section id="model" className="scroll-mt-20 px-5 py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="The model"
          title="Four streams in. Foresight out."
          sub="Trackers show you what you did. A model of your body tells you what happens next."
        />

        <ol className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li
              key={s.n}
              className="card-interactive relative animate-fade-up p-7"
              style={{ animationDelay: `${i * 90}ms` }}
            >
              <span className="font-display text-5xl font-bold text-ink/[.07]">{s.n}</span>
              <div className={`mt-3 grid h-12 w-12 place-items-center rounded-2xl ${tones[s.tone]}`}>
                <s.icon className="h-6 w-6" />
              </div>
              <h3 className="mt-5 font-display text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ─────────────────────────── agents ─────────────────────────── */

const AGENTS = [
  {
    icon: Workflow, name: "Orchestrator", tone: "text-pulse", bg: "bg-pulse-light",
    role: "Routes every event — a photo, a synced night of sleep, an uploaded panel — to the right specialists, and merges their answers into one picture of you.",
  },
  {
    icon: Utensils, name: "Logger", tone: "text-amber", bg: "bg-amber-light",
    role: "The vision specialist. Names the dish from a photo, sizes the serving, writes calories, protein, carbs, fat and fiber into your record.",
  },
  {
    icon: Stethoscope, name: "Physician", tone: "text-terra", bg: "bg-terra-light",
    role: "Reads every new data point against your biomarker history and reference ranges — what 148 LDL means, what it risks, what to change.",
  },
  {
    icon: TrendingUp, name: "Forecaster", tone: "text-plum", bg: "bg-plum-light",
    role: "Projects your trajectories. Recomputes where fiber, lipids and recovery are heading every time new data lands — and raises flags early.",
  },
  {
    icon: Rss, name: "Feed", tone: "text-forest", bg: "bg-forest-light",
    role: "Runs the social layer — composes your posts, scores competitions, keeps streaks honest — without ever touching your private health data.",
  },
];

// One meal, traced through the agent team.
const TRACE = [
  { t: "12:41:03", agent: "orchestrator", tone: "text-pulse", line: "meal.photo received → routing to logger + physician" },
  { t: "12:41:04", agent: "logger", tone: "text-amber", line: "dish: rajma chawal · 520 kcal · 22P/68C/14F · fiber 11g → written" },
  { t: "12:41:05", agent: "physician", tone: "text-terra", line: "fiber +11g vs 7-day deficit · LDL history checked → drift risk easing" },
  { t: "12:41:05", agent: "forecaster", tone: "text-plum", line: "weekly fiber projection ↑ 18g → 24g · next-panel outlook updated" },
  { t: "12:41:06", agent: "feed", tone: "text-forest", line: "post composed → published · competition scores recomputed" },
];

function Agents() {
  // Positions of the five orbit nodes, mirroring the five dots on the plate mark.
  const orbit = [
    { top: "-7%", left: "50%" },
    { top: "30%", left: "104%" },
    { top: "88%", left: "83%" },
    { top: "88%", left: "17%" },
    { top: "30%", left: "-4%" },
  ];

  return (
    <section id="agents" className="scroll-mt-20 border-y border-line bg-surface px-5 py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Agents"
          title="Five agents orbit every plate"
          sub="It's in the name — and on the logo. fiveplate isn't one model answering one prompt; it's a team of specialist AI agents, coordinated by an orchestrator, working your data the moment it lands."
        />

        <div className="mt-14 grid items-center gap-12 lg:grid-cols-[1fr_1.15fr]">
          {/* Orbit diagram — the brand mark made literal */}
          <div className="mx-auto w-full max-w-[340px]">
            <div className="relative mx-auto aspect-square w-64">
              <div className="absolute inset-0 rounded-full border-2 border-dashed border-line" />
              <div
                aria-hidden
                className="absolute inset-8 rounded-full opacity-20 blur-2xl"
                style={{ background: "radial-gradient(circle, rgb(var(--pulse)), transparent 70%)" }}
              />
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                <Logo size={88} />
              </div>
              {AGENTS.map((a, i) => (
                <div
                  key={a.name}
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ top: orbit[i].top, left: orbit[i].left }}
                >
                  <div className={`grid h-11 w-11 place-items-center rounded-2xl border border-line bg-bg shadow-lift ${a.tone}`}>
                    <a.icon className="h-5 w-5" />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-8 text-center text-sm leading-relaxed text-ink-muted">
              The five nodes on the plate are the five agents:{" "}
              {AGENTS.map((a, i) => (
                <span key={a.name}>
                  <strong className={`font-semibold ${a.tone}`}>{a.name}</strong>
                  {i < AGENTS.length - 2 ? ", " : i === AGENTS.length - 2 ? " and " : "."}
                </span>
              ))}
            </p>
          </div>

          {/* Agent trace — what actually fires when you log */}
          <div>
            <div className="overflow-hidden rounded-2xl bg-[#0B0F12] shadow-pop ring-1 ring-white/10">
              <div className="flex items-center justify-between border-b border-white/[.07] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Bot className="h-3.5 w-3.5 text-emerald-300" />
                  <span className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-white/60">
                    Agent trace · one logged meal
                  </span>
                </div>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
              </div>
              <div className="space-y-2.5 p-4 font-mono text-[11px] leading-relaxed">
                {TRACE.map((r) => (
                  <div key={r.t + r.agent} className="flex gap-3">
                    <span className="shrink-0 text-white/30">{r.t}</span>
                    <span className={`w-24 shrink-0 font-semibold ${r.tone}`}>{r.agent}</span>
                    <span className="min-w-0 text-white/70">{r.line}</span>
                  </div>
                ))}
                <div className="flex gap-3 pt-1">
                  <span className="shrink-0 text-white/30">12:41:06</span>
                  <span className="w-24 shrink-0 font-semibold text-pulse">orchestrator</span>
                  <span className="text-white/70">
                    done in 2.8s · model of you updated<span className="animate-pulse-dot ml-1 inline-block h-3 w-1.5 bg-emerald-300 align-middle" />
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {AGENTS.map((a) => (
                <div key={a.name} className="flex gap-3 rounded-2xl border border-line bg-bg p-4">
                  <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${a.bg}`}>
                    <a.icon className={`h-4 w-4 ${a.tone}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold">{a.name}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{a.role}</p>
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-center rounded-2xl border border-dashed border-line p-4 text-center">
                <p className="text-xs leading-relaxed text-ink-faint">
                  New specialists join the orbit as fiveplate grows —
                  <br />a labs parser, a sleep coach, a training planner.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── data bento ───────────────────────── */

function DataBento() {
  return (
    <section id="data" className="scroll-mt-20 px-5 py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Your data"
          title="The most complete picture of you, anywhere"
          sub="Your doctor sees you twice a year. Your watch sees your wrist. fiveplate sees the whole system — and what each part does to the others."
        />

        {/* Bento grid */}
        <div className="mt-14 grid gap-4 md:grid-cols-3">
          {/* Hero cell */}
          <article className="card relative overflow-hidden p-8 md:col-span-2 md:row-span-2">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-20 blur-3xl"
              style={{ background: "radial-gradient(circle, rgb(var(--pulse)), transparent 70%)" }}
            />
            <span className="pill-pulse">
              <Sparkles className="h-3 w-3" /> The core
            </span>
            <h3 className="mt-4 font-display text-3xl font-semibold leading-tight">
              From tracking to prediction
            </h3>
            <p className="mt-3 max-w-lg leading-relaxed text-ink-muted">
              Numbers in isolation are trivia. Connected, they become foresight. Seven
              days without fiber is a note in a diary — seven days without fiber
              <em className="text-ink"> plus a rising LDL history</em> is a forecast,
              and fiveplate makes it before your next panel does.
            </p>

            {/* Worked example */}
            <div className="mt-7 space-y-3">
              <div className="flex items-start gap-3 rounded-2xl border border-line bg-bg p-4">
                <span className="readout-label mt-1 shrink-0 text-pulse">Observed</span>
                <p className="text-sm leading-relaxed text-ink-muted">
                  Fiber averaged <strong className="tnum text-ink">9g/day</strong> for 7 days.
                  LDL rose <strong className="tnum text-ink">118 → 148 mg/dL</strong> across
                  your last three quarterly panels.
                </p>
              </div>
              <div className="flex items-start gap-3 rounded-2xl border border-line bg-bg p-4">
                <span className="readout-label mt-1 shrink-0 text-terra">Forecast</span>
                <p className="text-sm leading-relaxed text-ink-muted">
                  On this trajectory, LDL stays above the optimal &lt;100 range at your next
                  panel — the zone where cardiovascular risk starts compounding.
                </p>
              </div>
              <div className="flex items-start gap-3 rounded-2xl border border-pulse/30 bg-pulse-light/50 p-4">
                <span className="readout-label mt-1 shrink-0 text-pulse">Action</span>
                <p className="text-sm leading-relaxed text-ink">
                  Two legume-based meals a week and 25g+ daily fiber reverses the drift.
                  fiveplate tracks the correction meal by meal.
                </p>
              </div>
            </div>
          </article>

          <FeatureCell
            icon={Camera} tone="text-pulse" bg="bg-pulse-light"
            title="Meals, from a photo"
            body="AI reads calories, protein, carbs, fat and fiber off the plate — home food, street food, restaurant plates. No database searching."
          />
          <FeatureCell
            icon={FileText} tone="text-terra" bg="bg-terra-light"
            title="Bloodwork, decoded"
            body="Upload a panel and every marker lands against its optimal range — what 148 LDL means, where it should be, and what it risks if it stays."
          />
          <FeatureCell
            icon={Watch} tone="text-plum" bg="bg-plum-light"
            title="Your wearable's stream"
            body="Sleep stages, calorie burn, steps and heart rate flow in from Apple Health — the output side of your body's ledger."
          />
          <FeatureCell
            icon={TrendingUp} tone="text-forest" bg="bg-forest-light"
            title="Trends, not snapshots"
            body="A single reading is noise. fiveplate keeps your history so every marker becomes a direction — improving, holding, or drifting."
          />
          <FeatureCell
            icon={LineChart} tone="text-amber" bg="bg-amber-light"
            title="Goals that do the math"
            body="Target weight, timeline, and now your labs — daily calories and macros calibrated to where your body actually is."
          />
          <FeatureCell
            icon={Lock} tone="text-ink" bg="bg-elevated"
            title="Yours, and only yours"
            body="Health data is the most personal data there is. Everything is private by default — you choose what, if anything, ever reaches the feed."
          />
        </div>
      </div>
    </section>
  );
}

function FeatureCell({
  icon: Icon, title, body, tone, bg,
}: { icon: typeof Flame; title: string; body: string; tone: string; bg: string }) {
  return (
    <article className="card-interactive p-6">
      <div className={`grid h-11 w-11 place-items-center rounded-2xl ${bg}`}>
        <Icon className={`h-5 w-5 ${tone}`} />
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold leading-snug">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{body}</p>
    </article>
  );
}

/* ─────────────────────── foresight ──────────────────────────── */

const FORECASTS = [
  {
    icon: HeartPulse,
    tone: "text-terra",
    bg: "bg-terra-light",
    signal: "Lipids + diet",
    body: "History of high cholesterol, and the last two weeks of meals ran heavy on saturated fat. fiveplate flags the collision course — and the exact meals driving it — months before your next panel would.",
  },
  {
    icon: Moon,
    tone: "text-plum",
    bg: "bg-plum-light",
    signal: "Sleep + intake",
    body: "Five short nights in a row, and your logged intake always spikes the day after. The model surfaces the loop — poor sleep is eating your calorie target — so you can break it at the cause.",
  },
  {
    icon: Activity,
    tone: "text-pulse",
    bg: "bg-pulse-light",
    signal: "Burn + fuel",
    body: "Training load is up 40% but protein hasn't moved. Before it costs you recovery, fiveplate points at the gap and sizes it: 35g a day short, here's what covers it.",
  },
];

function Foresight() {
  return (
    <section id="foresight" className="scroll-mt-20 px-5 py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Foresight"
          title="Prevention, almost predicted"
          sub="When one model holds your meals, sleep, movement and blood history, problems announce themselves early. These are the calls it exists to make."
        />

        <div className="mt-14 grid items-start gap-6 lg:grid-cols-2">
          {/* Forecast cards */}
          <div className="space-y-4">
            {FORECASTS.map((c, i) => (
              <article key={c.signal} className="card-interactive animate-fade-up p-6" style={{ animationDelay: `${i * 90}ms` }}>
                <div className="flex items-center gap-3">
                  <div className={`grid h-10 w-10 place-items-center rounded-xl ${c.bg}`}>
                    <c.icon className={`h-5 w-5 ${c.tone}`} />
                  </div>
                  <span className="readout-label">{c.signal}</span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-ink-muted">{c.body}</p>
              </article>
            ))}
          </div>

          {/* The compounding-data pitch */}
          <div className="card relative overflow-hidden p-8">
            <div
              aria-hidden
              className="pointer-events-none absolute -left-24 -bottom-24 h-72 w-72 rounded-full opacity-15 blur-3xl"
              style={{ background: "radial-gradient(circle, rgb(var(--pulse-2)), transparent 70%)" }}
            />
            <span className="pill-pulse"><TrendingUp className="h-3 w-3" /> Compounding</span>
            <h3 className="mt-4 font-display text-2xl font-semibold leading-tight">
              Every day you log, the model knows you better
            </h3>
            <p className="mt-3 leading-relaxed text-ink-muted">
              A week in, it knows your macros. A quarter in, it holds your meals against a
              blood panel. A year in, it has seen how your body responds to food, sleep and
              training across seasons — a depth of personal data no annual checkup comes
              close to.
            </p>
            <ul className="mt-6 space-y-3">
              {[
                ["Week 1", "Your intake baseline: calories, macros, fiber, caffeine."],
                ["Month 1", "Your rhythms: sleep vs. appetite, training vs. recovery."],
                ["Quarter 1", "Your first panel lands — diet and labs finally in one frame."],
                ["Year 1", "Forecasts personal to your physiology, not population averages."],
              ].map(([when, what]) => (
                <li key={when} className="flex items-start gap-3">
                  <span className="readout-label mt-1 w-16 shrink-0 text-pulse">{when}</span>
                  <span className="text-sm leading-relaxed text-ink-muted">{what}</span>
                </li>
              ))}
            </ul>
            <Link href="/signup" className="btn-pulse mt-7 w-full py-3.5 text-base">
              Start compounding <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────── adherence (compete) ────────────────────── */

function Adherence() {
  return (
    <section className="border-y border-line bg-surface px-5 py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Adherence"
          title="A model is only as good as the data you feed it"
          sub="So fiveplate makes feeding it the easiest habit you have — streaks, friends, and a feed that makes logging feel like posting."
        />

        <div className="mt-14 grid gap-4 md:grid-cols-3">
          {[
            {
              icon: Flame, tone: "text-amber", bg: "bg-amber-light",
              title: "Streaks keep the feed alive",
              body: "One log a day keeps the flame — and an unbroken data stream is exactly what makes predictions sharp.",
            },
            {
              icon: Trophy, tone: "text-pulse", bg: "bg-pulse-light",
              title: "Compete on real signals",
              body: "Weekly boards on protein, meals and streaks against friends or your whole city. Healthy competition, feeding a serious dataset.",
            },
            {
              icon: Lock, tone: "text-ink", bg: "bg-elevated",
              title: "Social is optional",
              body: "The feed and boards exist to keep you logging. Every meal can stay private — the model works for you either way.",
            },
          ].map((c) => (
            <FeatureCell key={c.title} icon={c.icon} tone={c.tone} bg={c.bg} title={c.title} body={c.body} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────────── FAQ ────────────────────────────── */

const FAQS = [
  {
    q: "What exactly does fiveplate collect?",
    a: "What you choose to give it: meals (photo or typed), coffee, sleep and activity from Apple Health or your wearable, and the blood panels you upload — lipid profile, HbA1c, hemoglobin, vitamins and more. Each stream is optional; every stream you add makes the model of your body sharper.",
  },
  {
    q: "What runs under the hood?",
    a: "A team of specialist AI agents — the five nodes on the logo. An orchestrator routes every event to a logger agent (reads dishes from photos), a physician agent (checks new data against your biomarker history and reference ranges), a forecaster agent (recomputes your trajectories), and a feed agent (runs the social layer). One log fans out to the whole team and comes back as an updated model of you.",
  },
  {
    q: "What does it actually predict?",
    a: "Directions, not diagnoses. It connects your consumption patterns to your biomarker history and flags trajectories early — fiber consistently under target while LDL trends up, sleep loss driving intake spikes, protein lagging a training load. Each flag comes with the pattern behind it and a concrete correction.",
  },
  {
    q: "Is this medical advice?",
    a: "No. fiveplate surfaces patterns in your own data and explains standard reference ranges — it doesn't diagnose or treat anything. Think of it as the world's most complete briefing to bring to your doctor, not a replacement for one.",
  },
  {
    q: "How accurate is the meal AI?",
    a: "It's an estimate and says so — every analysis carries a confidence level, and you can correct any number in two taps. Corrections are remembered, so your regular dishes get sharper over time. Indian home cooking, street food and restaurant plates are all first-class.",
  },
  {
    q: "Who can see my health data?",
    a: "You. Meals are public or private per-log, and bloodwork, sleep and biometrics never appear in any feed, leaderboard or competition. The social layer runs on what you choose to share; the model runs on everything, privately.",
  },
  {
    q: "What does it cost?",
    a: "Nothing to start. Sign up, start your feed, connect your data — no card required.",
  },
];

function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 px-5 py-24">
      <div className="mx-auto max-w-3xl">
        <SectionHeading eyebrow="FAQ" title="Questions worth asking" />
        <div className="mt-12 divide-y divide-line">
          {FAQS.map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-semibold [&::-webkit-details-marker]:hidden">
                {f.q}
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-ink-muted transition group-open:rotate-45 group-open:border-pulse group-open:text-pulse">
                  +
                </span>
              </summary>
              <p className="mt-3 pr-11 text-sm leading-relaxed text-ink-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ────────────────────────── final CTA ───────────────────────── */

function FinalCta() {
  return (
    <section className="border-t border-line bg-surface px-5 py-24">
      {/* Deliberately a constant graphite slab in both themes — the console
          identity must not invert. */}
      <div className="relative mx-auto max-w-4xl overflow-hidden rounded-4xl bg-[#0B0F12] px-6 py-20 text-center shadow-pop ring-1 ring-white/10">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[620px] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
          style={{ background: "radial-gradient(circle, #34D399, #22D3EE 45%, transparent 70%)" }}
        />
        <div className="relative">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.22em] text-emerald-300/70">
            Live · from your first log
          </p>
          <h2 className="mx-auto mt-5 max-w-2xl font-display text-4xl font-bold leading-[1.1] text-white sm:text-5xl">
            Your body is already generating the data. Start listening.
          </h2>
          <p className="mx-auto mt-5 max-w-md text-lg leading-relaxed text-white/60">
            One photo starts the feed. Every log after it compounds into a model
            that sees around corners.
          </p>
          <Link
            href="/signup"
            className="group mt-9 inline-flex items-center justify-center gap-2 rounded-full bg-white px-8 py-4 text-base font-semibold text-[#0B0F12] shadow-lift transition hover:brightness-105 active:scale-[.97]"
          >
            Start your body&apos;s feed
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <p className="mt-5 text-sm text-white/40">Takes under a minute · no card required</p>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── footer ───────────────────────────── */

function Footer() {
  return (
    <footer className="border-t border-line bg-surface px-5 py-12">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 sm:flex-row">
        <div className="flex items-center gap-2.5">
          <Logo size={32} />
          <div>
            <p className="font-display text-lg font-bold leading-none">fiveplate</p>
            <p className="mt-1 text-xs text-ink-faint">A live feed of your body.</p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm">
          <Link href="/login" className="text-ink-muted transition hover:text-ink">Sign in</Link>
          <Link href="/signup" className="text-ink-muted transition hover:text-ink">Sign up</Link>
          <Link href="/privacy" className="text-ink-muted transition hover:text-ink">Privacy</Link>
          <Link href="/terms" className="text-ink-muted transition hover:text-ink">Terms</Link>
          <Link href="/support" className="text-ink-muted transition hover:text-ink">Support</Link>
        </nav>

        <p className="max-w-[260px] text-center text-xs leading-relaxed text-ink-faint sm:text-right">
          fiveplate surfaces patterns in your data — it is not a medical device.
          <br />© {new Date().getFullYear()} fiveplate
        </p>
      </div>
    </footer>
  );
}

/* ───────────────────────── shared bits ──────────────────────── */

function SectionHeading({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-pulse">{eyebrow}</p>
      <h2 className="mt-4 font-display text-4xl font-bold leading-[1.1] tracking-tight sm:text-[2.9rem]">{title}</h2>
      {sub && <p className="mx-auto mt-4 max-w-xl leading-relaxed text-ink-muted">{sub}</p>}
    </div>
  );
}
