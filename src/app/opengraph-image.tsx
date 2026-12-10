import { ImageResponse } from "next/og";

// Rendered once at build time and cached at the edge — this is the card
// LinkedIn, X, Slack and WhatsApp show when the link is shared.
export const runtime = "edge";
export const alt = "fiveplate — A live feed of your body.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// No emoji or remote fonts: both need a network fetch at render time and turn
// a failed request into a broken preview card on every share.
const SIGNALS = [
  { label: "INTAKE", value: "1,780 kcal", color: "#F5B342" },
  { label: "SLEEP", value: "7h 12m", color: "#A78BFA" },
  { label: "LDL", value: "148 mg/dL", color: "#F87160" },
  { label: "FIBER", value: "9g / 30g", color: "#34D399" },
];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0B0F12",
          padding: 72,
          position: "relative",
        }}
      >
        {/* Pulse glow */}
        <div
          style={{
            position: "absolute",
            top: -280,
            left: 180,
            width: 900,
            height: 700,
            borderRadius: 9999,
            background: "radial-gradient(circle, rgba(52,211,153,0.4) 0%, rgba(34,211,238,0.18) 45%, rgba(11,15,18,0) 70%)",
            display: "flex",
          }}
        />

        {/* Wordmark */}
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 56, height: 56, borderRadius: 16,
              background: "rgba(52,211,153,0.15)",
              border: "1px solid rgba(52,211,153,0.4)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <svg width="32" height="32" viewBox="0 0 24 24">
              <path
                d="M2 13 H7 L9.5 6 L13 19 L15.5 10.5 L17 13 H22"
                fill="none" stroke="#34D399" strokeWidth="2.2"
                strokeLinecap="round" strokeLinejoin="round"
              />
            </svg>
          </div>
          <div style={{ fontSize: 40, fontWeight: 700, color: "#EBF0F3", letterSpacing: -1 }}>
            fiveplate
          </div>
        </div>

        {/* Headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontSize: 84, fontWeight: 800, color: "#EBF0F3", letterSpacing: -3, lineHeight: 1.05 }}>
            A live feed
          </div>
          <div style={{ fontSize: 84, fontWeight: 800, color: "#34D399", letterSpacing: -3, lineHeight: 1.05 }}>
            of your body.
          </div>
          <div style={{ fontSize: 28, fontWeight: 600, color: "rgba(235,240,243,0.5)", marginTop: 8 }}>
            Meals · sleep · bloodwork — one model that sees what&apos;s coming
          </div>
        </div>

        {/* Signal chips */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 14 }}>
            {SIGNALS.map((s) => (
              <div
                key={s.label}
                style={{
                  display: "flex", flexDirection: "column", gap: 4,
                  padding: "16px 26px", borderRadius: 20,
                  background: "rgba(235,240,243,0.05)",
                  border: "1px solid rgba(235,240,243,0.10)",
                }}
              >
                <div style={{ fontSize: 17, fontWeight: 700, color: "rgba(235,240,243,0.45)", letterSpacing: 2 }}>
                  {s.label}
                </div>
                <div style={{ fontSize: 34, fontWeight: 800, color: s.color }}>{s.value}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", fontSize: 24, fontWeight: 600, color: "rgba(235,240,243,0.5)" }}>
            Predictive health
          </div>
        </div>
      </div>
    ),
    size,
  );
}
