import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk, IBM_Plex_Mono } from "next/font/google";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://fiveplate.com";

// Self-hosted by Next at build time: no third-party request on the critical
// path. Inter carries body copy, Space Grotesk carries display headings, and
// IBM Plex Mono carries biometric readouts — the typographic signature of the
// console aesthetic.
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

const TITLE = "fiveplate — A live feed of your body";
const DESCRIPTION =
  "Every meal, every night of sleep, every blood panel — one continuously updating model of your body. fiveplate connects what you eat to what your labs say, and flags what's coming before it arrives.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s · fiveplate" },
  description: DESCRIPTION,
  applicationName: "fiveplate",
  keywords: [
    "predictive health", "health analytics", "blood panel tracking", "lipid profile",
    "AI nutrition analysis", "Apple Health integration", "sleep tracking",
    "preventive health platform", "macro tracking", "biomarker trends",
  ],
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
    siteName: "fiveplate",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F8F9" },
    { media: "(prefers-color-scheme: dark)", color: "#090C0E" },
  ],
};

// Runs before first paint so a dark-mode visitor never sees a white flash.
const THEME_INIT = `(function(){try{var s=localStorage.getItem("fp-theme");var d=s?s==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;if(d)document.documentElement.classList.add("dark")}catch(e){}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${plexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body className="font-sans">{children}</body>
    </html>
  );
}
