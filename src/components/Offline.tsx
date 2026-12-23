"use client";

import { useEffect } from "react";

/** Keeps the app usable without a connection after the first visit. */
export function Offline() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    navigator.serviceWorker
      .register(`${base}/sw.js`)
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        const loaded = performance
          .getEntriesByType("resource")
          .map((entry) => entry.name)
          .filter((name) => name.startsWith(window.location.origin) && !name.includes("/api/"));
        registration.active?.postMessage([window.location.href.split("#")[0], ...new Set(loaded)]);
      })
      .catch(() => {
        // Offline use is a bonus; the app works without it.
      });
  }, []);
  return null;
}
