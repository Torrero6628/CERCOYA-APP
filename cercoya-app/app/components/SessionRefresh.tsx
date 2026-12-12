"use client";

import { useEffect } from "react";
import { getTaxiyaSession } from "@/lib/taxiya-session";

export default function SessionRefresh() {
  useEffect(() => {
    const refresh = () => { void getTaxiyaSession(); };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return null;
}
