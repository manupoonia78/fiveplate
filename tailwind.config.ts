import type { Config } from "tailwindcss";

// Colors are driven by CSS custom properties (see globals.css) so light and
// dark themes swap without duplicating a single utility class. Each var holds
// a bare "R G B" triplet, which keeps Tailwind's alpha modifiers working
// (e.g. `bg-surface/60`, `text-ink/40`).
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: v("bg"),
        surface: v("surface"),
        elevated: v("elevated"),
        ink: {
          DEFAULT: v("ink"),
          muted: v("ink-muted"),
          faint: v("ink-faint"),
        },
        line: v("line"),
        // Brand signal — emerald into cyan, the color of a live reading.
        pulse: {
          DEFAULT: v("pulse"),
          2: v("pulse-2"),
          light: v("pulse-light"),
        },
        // Data channels: amber = energy, forest = protein/biometrics,
        // terra = heart/risk, plum = sleep/recovery.
        amber: {
          DEFAULT: v("amber"),
          light: v("amber-light"),
        },
        forest: {
          DEFAULT: v("forest"),
          light: v("forest-light"),
        },
        terra: {
          DEFAULT: v("terra"),
          light: v("terra-light"),
        },
        plum: {
          DEFAULT: v("plum"),
          light: v("plum-light"),
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        display: ["var(--font-display)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        // Two-layer shadows: a tight contact shadow plus a wide ambient one.
        soft: "0 1px 2px rgb(var(--shadow) / 0.05), 0 4px 16px rgb(var(--shadow) / 0.05)",
        lift: "0 2px 4px rgb(var(--shadow) / 0.05), 0 12px 32px rgb(var(--shadow) / 0.09)",
        pop: "0 4px 8px rgb(var(--shadow) / 0.06), 0 24px 56px rgb(var(--shadow) / 0.14)",
        glow: "0 8px 32px rgb(var(--pulse) / 0.30)",
      },
      borderRadius: {
        "4xl": "2rem",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(14px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "scale-in": {
          from: { opacity: "0", transform: "scale(.96)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-12px)" },
        },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
        "draw-ring": {
          from: { strokeDashoffset: "var(--ring-circumference)" },
        },
        // ECG trace sweep used by the landing hero and brand mark.
        "ecg-draw": {
          from: { strokeDashoffset: "var(--ecg-length, 600)" },
          to: { strokeDashoffset: "0" },
        },
        "pulse-dot": {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.45", transform: "scale(0.8)" },
        },
      },
      animation: {
        "fade-up": "fade-up .6s cubic-bezier(.22,1,.36,1) both",
        "fade-in": "fade-in .5s ease both",
        "scale-in": "scale-in .35s cubic-bezier(.22,1,.36,1) both",
        float: "float 6s ease-in-out infinite",
        shimmer: "shimmer 1.8s infinite",
        marquee: "marquee 38s linear infinite",
        "draw-ring": "draw-ring 1.1s cubic-bezier(.22,1,.36,1) both",
        "ecg-draw": "ecg-draw 2.4s cubic-bezier(.4,0,.2,1) both",
        "pulse-dot": "pulse-dot 1.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
