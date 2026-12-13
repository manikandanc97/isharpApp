"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { isProtectedRoute } from "@/lib/auth-redirect";

const SessionExpiryProvider = dynamic(
  () =>
    import("./session-expiry-provider").then((m) => m.SessionExpiryProvider),
  { ssr: false },
);

export function RouteScopedSessionExpiry() {
  const pathname = usePathname();
  if (!pathname || !isProtectedRoute(pathname)) {
    return null;
  }
  return <SessionExpiryProvider />;
}
