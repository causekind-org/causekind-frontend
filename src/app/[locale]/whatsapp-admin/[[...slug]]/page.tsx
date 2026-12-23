"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Box, Megaphone, FileText, HandCoins, Handshake, Flag, Headphones, Inbox, LayoutDashboard, UserPlus, ListChecks, RefreshCw, ScrollText } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { waBadges } from "@/lib/api";
import { playWhatsAppHumanAlert, useWhatsAppHumanAlert } from "@/features/whatsapp-admin/useWhatsAppHumanAlert";
import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { Button } from "@/components/ui/button";
import { WhatsAppAdminShell, WhatsAppPageHead, type WhatsAppRailItem } from "@/features/whatsapp-admin/WhatsAppAdminShell";
import { WhatsAppOverviewPanel, type WhatsAppAdminView } from "@/features/whatsapp-admin/WhatsAppOverviewPanel";
import { WhatsAppInboxPanel } from "@/features/whatsapp-admin/WhatsAppInboxPanel";
import { WhatsAppItemsHub } from "@/features/whatsapp-admin/WhatsAppItemsHub";
import { WhatsAppMessageLogPanel } from "@/features/whatsapp-admin/WhatsAppMessageLogPanel";
import { WhatsAppTemplatesPanel } from "@/features/whatsapp-admin/WhatsAppTemplatesPanel";
import { WhatsAppConsentPanel } from "@/features/whatsapp-admin/WhatsAppConsentPanel";
import { WhatsAppCampaignsPanel } from "@/features/whatsapp-admin/WhatsAppCampaignsPanel";
import { WhatsAppReportsPanel } from "@/features/whatsapp-admin/WhatsAppReportsPanel";
import { WhatsAppMatchingPanel } from "@/features/whatsapp-admin/WhatsAppMatchingPanel";
import { WhatsAppSupportReportPanel } from "@/features/whatsapp-admin/WhatsAppSupportReportPanel";
import { WhatsAppRegistrationsPanel } from "@/features/whatsapp-admin/WhatsAppRegistrationsPanel";
import { WhatsAppFundraisersPanel } from "@/features/whatsapp-admin/WhatsAppFundraisersPanel";
import { WhatsAppFundraiserApplication } from "@/features/whatsapp-admin/WhatsAppFundraiserApplication";

const PAGES: Record<WhatsAppAdminView, { label: string; title: string; description: string; icon: WhatsAppRailItem<WhatsAppAdminView>["icon"] }> = {
  inbox: { label: "Inbox", title: "Inbox", description: "Chats with the CauseKind number.", icon: Inbox },
  items: { label: "Items", title: "Items: offers & requests", description: "What donors offer and what donees ask for on WhatsApp. Verify donees here.", icon: Box },
  matching: { label: "Matching", title: "Matching", description: "Give a donor's item to a verified donee request: from CauseKind inventory, or straight from the donor.", icon: Handshake },
  registrations: { label: "Registrations", title: "Registrations", description: "Donors and donees who registered on WhatsApp, and the step each one has reached.", icon: UserPlus },
  fundraisers: { label: "Fundraisers", title: "Fundraiser requests", description: "Fundraisers started on WhatsApp, and the step each one has reached.", icon: HandCoins },
  human: { label: "Human help", title: "Talk to a human", description: "Who asked for a person, their query, and what the team did on the call.", icon: Headphones },
  messages: { label: "Messages", title: "Message history", description: "Every message we sent, with delivery status.", icon: ScrollText },
  templates: { label: "Templates", title: "Template library", description: "Our 12 Meta-approved templates and how they are doing.", icon: FileText },
  campaigns: { label: "Campaigns", title: "Campaigns", description: "Send an approved template to people who agreed to hear from us. Slow, tested and approved first.", icon: Megaphone },
  consent: { label: "Consent", title: "Consent", description: "Who agreed to WhatsApp updates, and who said STOP.", icon: ListChecks },
  reports: { label: "Reported", title: "Reported numbers", description: "Numbers the team reported from the Inbox, with the reason.", icon: Flag },
  overview: { label: "Reports", title: "Overview", description: "Today's numbers and whether WhatsApp is set up.", icon: LayoutDashboard },
};
const ORDER: WhatsAppAdminView[] = ["inbox", "registrations", "items", "matching", "fundraisers", "human", "messages", "templates", "campaigns", "consent", "reports", "overview"];

const BADGE_TABS: WhatsAppAdminView[] = ["inbox", "registrations", "items", "matching", "fundraisers", "human", "reports"];

/** Each tab has its own address, e.g. /whatsapp-admin/registrations (owner, 2026-12-09). */
const SLUG: Record<WhatsAppAdminView, string> = {
  inbox: "inbox", registrations: "registrations", items: "items", matching: "matching", fundraisers: "fundraisers",
  human: "human-help", messages: "messages", templates: "templates", campaigns: "campaigns", consent: "consent", reports: "reported", overview: "reports",
};
const VIEW_OF: Record<string, WhatsAppAdminView> = Object.fromEntries(
  Object.entries(SLUG).map(([v, s]) => [s, v as WhatsAppAdminView]));

/** WhatsApp admin at /whatsapp-admin/<tab> (the layout checks sign-in and the WHATSAPP permission). */
export default function WhatsAppAdminPage() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const slug = useParams<{ slug?: string[] }>().slug ?? [];
  const view: WhatsAppAdminView = VIEW_OF[slug[0] ?? ""] ?? "inbox";
  // /whatsapp-admin/fundraisers/<application id> opens that application inside this admin.
  const fundraiserId = view === "fundraisers" && slug[1] && /^\d+$/.test(slug[1]) ? Number(slug[1]) : null;
  const setView = (v: WhatsAppAdminView) => router.push(`/whatsapp-admin/${SLUG[v]}`);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [refresh, setRefresh] = useState(0);
  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  useWhatsAppHumanAlert(() => setView("human"));

  // Rail badges: what is new in a tab since it was last opened on this browser. The open tab counts as seen.
  const loadBadges = () => {
    const seen: Record<string, string> = {};
    for (const id of BADGE_TABS) {
      const key = `wa-seen-${id}`;
      if (id === view || !localStorage.getItem(key)) localStorage.setItem(key, String(Date.now()));
      if (id !== view) seen[id] = localStorage.getItem(key)!;
    }
    waBadges(seen).then(setCounts).catch(() => {});
  };
  useEffect(loadBadges, [view, refresh]);
  useWhatsAppAutoRefresh(loadBadges, 10);

  const items = ORDER.map((id) => ({
    id, label: PAGES[id].label, icon: PAGES[id].icon,
    badge: id === view ? undefined : counts[id],
  }));
  const page = PAGES[view];

  return (
    <WhatsAppAdminShell items={items} active={view} onSelect={setView} email={user?.email ?? ""}
      isSuperAdmin={isSuperAdmin} onSignOut={logout}>
      {view === "inbox" ? (
        <WhatsAppInboxPanel email={user?.email ?? ""} />
      ) : (
        <div key={refresh} className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8">
          <WhatsAppPageHead title={page.title} description={page.description}
            actions={<>
              {view === "human" && <Button variant="outline" onClick={playWhatsAppHumanAlert}>Test sound</Button>}
              <Button variant="outline" onClick={() => setRefresh((r) => r + 1)}><RefreshCw className="size-4" /> Refresh</Button>
            </>} />
          {view === "overview" && <WhatsAppOverviewPanel onOpen={setView} />}
          {view === "items" && <WhatsAppItemsHub />}
          {view === "matching" && <WhatsAppMatchingPanel />}
          {view === "human" && <WhatsAppSupportReportPanel />}
          {view === "registrations" && <WhatsAppRegistrationsPanel />}
          {view === "fundraisers" && (fundraiserId
            ? <WhatsAppFundraiserApplication id={fundraiserId} onBack={() => setView("fundraisers")} />
            : <WhatsAppFundraisersPanel />)}
          {view === "messages" && <WhatsAppMessageLogPanel isSuperAdmin={isSuperAdmin} />}
          {view === "templates" && <WhatsAppTemplatesPanel isSuperAdmin={isSuperAdmin} />}
          {view === "campaigns" && <WhatsAppCampaignsPanel isSuperAdmin={isSuperAdmin} />}
          {view === "consent" && <WhatsAppConsentPanel isSuperAdmin={isSuperAdmin} />}
          {view === "reports" && <WhatsAppReportsPanel />}
        </div>
      )}
    </WhatsAppAdminShell>
  );
}
