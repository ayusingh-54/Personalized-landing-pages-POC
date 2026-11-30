"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Sends a page-view beacon for the demo website. In production this would be a
// tracking snippet plus a visitor identification provider.
export function Tracker() {
  const pathname = usePathname();
  useEffect(() => {
    let sid = sessionStorage.getItem("pilot_session");
    if (!sid) {
      sid = Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem("pilot_session", sid);
    }
    fetch("/api/track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: pathname, sessionId: sid }),
    }).catch(() => {});
  }, [pathname]);
  return null;
}
