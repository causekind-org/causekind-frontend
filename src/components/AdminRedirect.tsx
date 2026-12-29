"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";

/**
 * Normal admins must only ever see the admin dashboard.
 * If an authenticated ADMIN lands on any non-/admin route
 * (home, login, profile, etc.), bounce them to /admin/dashboard.
 * Mounted once in the root layout alongside SuperAdminRedirect.
 */
/** The staff CRM portal, with or without a locale prefix. */
export function isCrmPath(pathname: string) {
  return pathname === "/crm" || pathname.startsWith("/crm/") || /^\/[a-z]{2}(-[A-Za-z]{2})?\/crm(\/|$)/.test(pathname);
}

/** The WhatsApp admin (/whatsapp-admin), with or without a locale prefix. */
export function isWhatsAppAdminPath(pathname: string) {
  return pathname === "/whatsapp-admin" || pathname.startsWith("/whatsapp-admin/")
    || /^\/[a-z]{2}(-[A-Za-z]{2})?\/whatsapp-admin(\/|$)/.test(pathname);
}

/** The admin form's live phone preview of a page (/preview/...), shown inside the admin page itself. */
export function isPreviewPath(pathname: string) {
  return pathname.startsWith("/preview/") || /^\/[a-z]{2}(-[A-Za-z]{2})?\/preview\//.test(pathname);
}

/**
 * A public campaign, fundraiser or monthly mission page itself (/sahas/<slug>, /fundraisers/<id>,
 * /monthly-pledge/<slug>), which admins open
 * from "View public page" to check what donors see (2026-12-19). Read-only: their donate, give and
 * report pages still send admins back to the dashboard.
 */
export function isPublicCausePagePath(pathname: string) {
  const path = pathname.replace(/^\/[a-z]{2}(-[A-Za-z]{2})?(?=\/)/, "");
  return /^\/(sahas|fundraisers|monthly-pledge)\/[^/]+\/?$/.test(path);
}

/** Staff consoles with their own shell, where admins and super admins also work. */
export function isStaffConsolePath(pathname: string) {
  return isCrmPath(pathname) || isWhatsAppAdminPath(pathname);
}

export function AdminRedirect() {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (isLoading || !user) return;
    // /crm and /whatsapp-admin are staff consoles: admins (their staff logins included) work there too.
    // The admin form's phone preview frame shows a public page on purpose (2026-12-19).
    if (user.role === "ADMIN" && !pathname.startsWith("/admin") && !isStaffConsolePath(pathname) && !isPreviewPath(pathname) && !isPublicCausePagePath(pathname)) {
      router.replace("/admin/dashboard");
    }
  }, [user, isLoading, pathname, router]);

  return null;
}
