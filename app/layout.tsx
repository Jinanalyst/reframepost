import type { Metadata } from "next";
// Self-hosted via npm so the build never has to download from Google Fonts.
import "@fontsource-variable/inter";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/700.css";
import "./globals.css";

const title = "Reframe — LinkedIn content strategy for founders";
const description = "Turn tweets into LinkedIn content in your own voice. Track visits and signups, then plan your next week.";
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
