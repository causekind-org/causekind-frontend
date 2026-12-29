"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { superAdminRedirectTarget } from "@/features/admin-console/superAdminRedirect";

/**
 * The super-admin console became part of /admin/dashboard (unified admin
 * console, Dec 2026). This route stays only so old links and bookmarks still
 * land on the same page; access is decided there.
 */
export default function SuperAdminPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace(superAdminRedirectTarget(window.location.search));
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <Loader2 className="size-7 animate-spin text-muted-foreground" aria-label="Opening the admin console" />
    </div>
  );
}
