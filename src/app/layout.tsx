import "./globals.css";
import type { Metadata } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://fiveplate.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "fiveplate — Snap. Analyze. Share. Compete.",
  description: "AI-powered meal logging meets social competition.",
  openGraph: {
    title: "fiveplate",
    description: "AI-powered meal logging meets social competition.",
    url: SITE_URL,
    siteName: "fiveplate",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "fiveplate",
    description: "AI-powered meal logging meets social competition.",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  );
}
