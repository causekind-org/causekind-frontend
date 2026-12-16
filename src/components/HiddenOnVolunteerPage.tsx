"use client";

// Visitor path without the internal /en segment, so server and client agree (React #418).
import { useSitePathname as usePathname } from "@/lib/useSitePathname";
import { isStaffConsolePath } from "./AdminRedirect";
import { STAFF_PATH } from "@/lib/internalTraffic";

/**
 * The volunteer page is opened from a private link and shows a donor's address: no site chrome,
 * and no analytics or session recording, which could capture the link's #token or the address.
 * Website Assessment candidate pages (/website-assessment) carry a private #token too, and are a
 * focused workspace for testers, so they get the same treatment.
 * The staff CRM portal (/crm) has its own shell, so the site's header, footer and floating
 * widgets stay off there too.
 */
export function HiddenOnVolunteerPage({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  return pathname.startsWith("/volunteer-handover") || pathname.startsWith("/website-assessment") || isStaffConsolePath(pathname)
    ? null : <>{children}</>;
}

/** Keeps trackers off staff pages (/admin, /super-admin) so they never load there. */
export function HiddenOnStaffPage({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  return STAFF_PATH.test(pathname) ? null : <>{children}</>;
}
