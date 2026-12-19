"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { isPreviewPath, isPublicCausePagePath, isStaffConsolePath } from "./AdminRedirect";

/**
 * Super admins only see the staff consoles. If an authenticated SUPER_ADMIN
 * lands on a public or member route (home, dashboard, profile, etc.), bounce
 * them to /super-admin. /admin (the one admin console) is allowed. Mounted
 * once in the root layout.
 */
export function SuperAdminRedirect() {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (isLoading || !user) return;
    // /admin is the one admin console; super admins work there too.
    if (user.role === "SUPER_ADMIN" && !pathname.startsWith("/super-admin") && !pathname.startsWith("/admin")
        && !isStaffConsolePath(pathname) && !isPreviewPath(pathname) && !isPublicCausePagePath(pathname)) {
      router.replace("/admin/dashboard");
    }
  }, [user, isLoading, pathname, router]);

  return null;
}
