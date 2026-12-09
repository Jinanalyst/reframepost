"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Defaults the user's timezone to the browser's, once, if it's still the "UTC" default. */
export default function TimezoneSync({ stored }: { stored: string }) {
  const router = useRouter();
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (stored !== "UTC" || !tz || tz === "UTC" || sessionStorage.getItem("tz-synced")) return;
    sessionStorage.setItem("tz-synced", "1");
    fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ timezone: tz }) })
      .then((r) => r.ok && router.refresh());
  }, [stored, router]);
  return null;
}
