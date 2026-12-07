"use client";

import { useEffect } from "react";

// Registers /sw.js (see public/sw.js). Only in production builds: in
// development its asset caching would serve stale files under hot reload.
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch((error) => console.error("Service worker registration failed", error));
  }, []);
  return null;
}
