import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const grotesk = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-grotesk" });

const title = "Tweet to LinkedIn Post Converter (Free) — Reframe";
const description = "Paste a tweet that already worked. Get three LinkedIn-ready versions in your voice, then schedule them. $49 once, no subscription.";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://reframeposts.site"),
  title, description,
  icons: { icon: "/favicon.svg" },
  openGraph: { title, description, type: "website", siteName: "Reframe" },
  twitter: { card: "summary_large_image", title, description },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en" className={`${inter.variable} ${grotesk.variable}`}><body>{children}</body></html>);
}
