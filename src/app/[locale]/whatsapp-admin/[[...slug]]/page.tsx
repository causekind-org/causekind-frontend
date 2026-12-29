"use client";

import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useWhatsAppHumanAlert } from "@/features/whatsapp-admin/useWhatsAppHumanAlert";
import { useWhatsAppMessageAlert } from "@/features/whatsapp-admin/useWhatsAppMessageAlert";
import { WhatsAppAdminShell } from "@/features/whatsapp-admin/WhatsAppAdminShell";
import type { WhatsAppAdminView } from "@/features/whatsapp-admin/WhatsAppOverviewPanel";
import { WA_ORDER, WA_PAGES, WA_SLUG, WA_VIEW_OF, WhatsAppViewContent, useWhatsAppBadges } from "@/features/whatsapp-admin/WhatsAppConsole";

/**
 * WhatsApp admin at /whatsapp-admin/<tab> (the layout checks sign-in and the WHATSAPP permission).
 * Kept for WhatsApp staff logins; admins and super admins also have it as a section of /admin/dashboard.
 */
export default function WhatsAppAdminPage() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const slug = useParams<{ slug?: string[] }>().slug ?? [];
  const view: WhatsAppAdminView = WA_VIEW_OF[slug[0] ?? ""] ?? "inbox";
  // /whatsapp-admin/fundraisers/<application id> opens that application inside this admin.
  const fundraiserId = view === "fundraisers" && slug[1] && /^\d+$/.test(slug[1]) ? Number(slug[1]) : null;
  const setView = (v: WhatsAppAdminView) => router.push(`/whatsapp-admin/${WA_SLUG[v]}`);
  useWhatsAppHumanAlert(() => setView("human"));
  useWhatsAppMessageAlert(view === "inbox", () => setView("inbox"));
  const counts = useWhatsAppBadges(view, 0);

  const items = WA_ORDER.map((id) => ({
    id, label: WA_PAGES[id].label, icon: WA_PAGES[id].icon,
    badge: id === view ? undefined : counts[id],
  }));

  return (
    <WhatsAppAdminShell items={items} active={view} onSelect={setView} email={user?.email ?? ""}
      isSuperAdmin={user?.role === "SUPER_ADMIN"} onSignOut={logout}>
      <WhatsAppViewContent view={view} setView={setView} fundraiserId={fundraiserId} onBackFromFundraiser={() => setView("fundraisers")} />
    </WhatsAppAdminShell>
  );
}
