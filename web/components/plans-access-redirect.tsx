"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import type { AuthenticatedSession } from "@/lib/auth-session";

const ACCESS_REFRESH_INTERVAL_MS = 60_000;
const ACCESS_REFRESH_COOLDOWN_MS = 5_000;

export function PlansAccessRedirect() {
  const router = useRouter();
  const inFlightRef = useRef<Promise<void> | null>(null);
  const lastCheckedAtRef = useRef<number>(0);

  useEffect(() => {
    let active = true;

    async function refreshAccess(force = false) {
      if (inFlightRef.current) return inFlightRef.current;
      const now = Date.now();
      if (!force && now - lastCheckedAtRef.current < ACCESS_REFRESH_COOLDOWN_MS) {
        return;
      }
      lastCheckedAtRef.current = now;

      const task = (async () => {
        try {
          const response = await fetch("/api/session", { cache: "no-store" });
          if (!response.ok || !active) return;

          const session = (await response.json()) as AuthenticatedSession;
          if (
            session.roles.includes("STUDENT") &&
            session.studentAccess?.hasLearningAccess
          ) {
            router.replace("/dashboard/student");
            router.refresh();
          }
        } catch {
          // Keep the activation page usable while the API is temporarily down.
        }
      })().finally(() => {
        if (inFlightRef.current === task) {
          inFlightRef.current = null;
        }
      });

      inFlightRef.current = task;
      return task;
    }

    void refreshAccess(true);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshAccess();
      }
    }, ACCESS_REFRESH_INTERVAL_MS);
    const onFocus = () => {
      if (document.visibilityState === "visible") {
        void refreshAccess();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshAccess();
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [router]);

  return null;
}
