import type { Metadata } from "next";
// Self-hosted via npm so the build never has to download from Google Fonts.
import "@fontsource-variable/inter";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/700.css";
import "./globals.css";

const title = "Tweet to LinkedIn Post Converter (Free) — Reframe";
const description = "Paste a tweet that already worked. Get three LinkedIn-ready versions in your voice, then schedule them. $49 once, no subscription.";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://reframepost.site"),
  title, description,
  icons: { icon: "/favicon.svg" },
  openGraph: { title, description, type: "website", siteName: "Reframe" },
  twitter: { card: "summary_large_image", title, description },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
