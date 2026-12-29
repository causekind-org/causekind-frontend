"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Megaphone, FileText, HandCoins, Handshake, Flag, Headphones, Inbox, LayoutDashboard, UserPlus, ListChecks, RefreshCw, ScrollText } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { waBadges } from "@/lib/api";
import { readUrlParam, writeUrlParams } from "@/components/admin/adminUrlState";
import { Button } from "@/components/ui/button";
import { playWhatsAppHumanAlert, useWhatsAppHumanAlert } from "./useWhatsAppHumanAlert";
import { useWhatsAppMessageAlert } from "./useWhatsAppMessageAlert";
import { useWhatsAppAutoRefresh } from "./useWhatsAppAutoRefresh";
import { WhatsAppPageHead, type WhatsAppRailItem } from "./WhatsAppAdminShell";
import { WhatsAppOverviewPanel, type WhatsAppAdminView } from "./WhatsAppOverviewPanel";
import { WhatsAppAnalyticsPanel } from "./WhatsAppAnalyticsPanel";
import { WhatsAppInboxPanel } from "./WhatsAppInboxPanel";
import { WhatsAppItemsHub } from "./WhatsAppItemsHub";
import { WhatsAppMessageLogPanel } from "./WhatsAppMessageLogPanel";
import { WhatsAppTemplatesPanel } from "./WhatsAppTemplatesPanel";
import { WhatsAppConsentPanel } from "./WhatsAppConsentPanel";
import { WhatsAppCampaignsPanel } from "./WhatsAppCampaignsPanel";
import { WhatsAppReportsPanel } from "./WhatsAppReportsPanel";
import { WhatsAppMatchingPanel } from "./WhatsAppMatchingPanel";
import { WhatsAppSupportReportPanel } from "./WhatsAppSupportReportPanel";
import { WhatsAppRegistrationsPanel } from "./WhatsAppRegistrationsPanel";
import { WhatsAppFundraisersPanel } from "./WhatsAppFundraisersPanel";
import { WhatsAppFundraiserApplication } from "./WhatsAppFundraiserApplication";
import "@/styles/whatsapp-admin.css";

/**
 * The WhatsApp admin's pages, shared by the standalone /whatsapp-admin (its own rail) and the
 * WhatsApp section of the admin console (a tab strip in the right panel, owner 2026-12-24).
 */
export const WA_PAGES: Record<WhatsAppAdminView, { label: string; title: string; description: string; icon: WhatsAppRailItem<WhatsAppAdminView>["icon"] }> = {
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
  overview: { label: "Reports", title: "Reports", description: "Messages, charges and reads from Meta, today's numbers, and whether WhatsApp is set up.", icon: LayoutDashboard },
};
export const WA_ORDER: WhatsAppAdminView[] = ["inbox", "registrations", "items", "matching", "fundraisers", "human", "messages", "templates", "campaigns", "consent", "reports", "overview"];
const BADGE_TABS: WhatsAppAdminView[] = ["inbox", "registrations", "items", "matching", "fundraisers", "human", "reports"];

/** Each tab has its own address, e.g. /whatsapp-admin/registrations (owner, 2026-12-09). */
export const WA_SLUG: Record<WhatsAppAdminView, string> = {
  inbox: "inbox", registrations: "registrations", items: "items", matching: "matching", fundraisers: "fundraisers",
  human: "human-help", messages: "messages", templates: "templates", campaigns: "campaigns", consent: "consent", reports: "reported", overview: "reports",
};
export const WA_VIEW_OF: Record<string, WhatsAppAdminView> = Object.fromEntries(
  Object.entries(WA_SLUG).map(([v, s]) => [s, v as WhatsAppAdminView]));

/** Tab badges: what is new in a tab since it was last opened on this browser. The open tab counts as seen. */
export function useWhatsAppBadges(view: WhatsAppAdminView, refresh: number) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const load = () => {
    const seen: Record<string, string> = {};
    for (const id of BADGE_TABS) {
      const key = `wa-seen-${id}`;
      if (id === view || !localStorage.getItem(key)) localStorage.setItem(key, String(Date.now()));
      if (id !== view) seen[id] = localStorage.getItem(key)!;
    }
    waBadges(seen).then(setCounts).catch(() => {});
  };
  useEffect(load, [view, refresh]);
  useWhatsAppAutoRefresh(load, 10);
  return counts;
}

/** One WhatsApp page: its heading, Refresh, and the panel. The inbox fills its frame on its own. */
export function WhatsAppViewContent({ view, setView, fundraiserId, onBackFromFundraiser, onOpenFundraiser, embedded = false }: {
  view: WhatsAppAdminView;
  setView: (v: WhatsAppAdminView) => void;
  fundraiserId: number | null;
  onBackFromFundraiser: () => void;
  /** Console only: open a fundraiser application in place. */
  onOpenFundraiser?: (id: number) => void;
  embedded?: boolean;
}) {
  const { user } = useAuth();
  const [refresh, setRefresh] = useState(0);
  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  if (view === "inbox") return <WhatsAppInboxPanel email={user?.email ?? ""} />;
  const page = WA_PAGES[view];
  return (
    <div key={refresh} className={embedded ? "w-full px-4 py-6 sm:px-6" : "mx-auto w-full max-w-6xl px-4 py-8 sm:px-8"}>
      <WhatsAppPageHead title={page.title} description={page.description}
        actions={<>
          {view === "human" && <Button variant="outline" onClick={playWhatsAppHumanAlert}>Test sound</Button>}
          <Button variant="outline" onClick={() => setRefresh((r) => r + 1)}><RefreshCw className="size-4" /> Refresh</Button>
        </>} />
      {view === "overview" && (
        <div className="space-y-8">
          <WhatsAppAnalyticsPanel />
          <section className="space-y-4 border-t pt-6">
            <h2 className="text-lg font-semibold">Today and setup</h2>
            <WhatsAppOverviewPanel onOpen={setView} />
          </section>
        </div>
      )}
      {view === "items" && <WhatsAppItemsHub />}
      {view === "matching" && <WhatsAppMatchingPanel />}
      {view === "human" && <WhatsAppSupportReportPanel />}
      {view === "registrations" && <WhatsAppRegistrationsPanel />}
      {view === "fundraisers" && (fundraiserId
        ? <WhatsAppFundraiserApplication key={fundraiserId} id={fundraiserId} onBack={onBackFromFundraiser} onOpen={onOpenFundraiser} />
        : <WhatsAppFundraisersPanel onOpen={onOpenFundraiser} />)}
      {view === "messages" && <WhatsAppMessageLogPanel isSuperAdmin={isSuperAdmin} />}
      {view === "templates" && <WhatsAppTemplatesPanel isSuperAdmin={isSuperAdmin} />}
      {view === "campaigns" && <WhatsAppCampaignsPanel isSuperAdmin={isSuperAdmin} />}
      {view === "consent" && <WhatsAppConsentPanel isSuperAdmin={isSuperAdmin} />}
      {view === "reports" && <WhatsAppReportsPanel />}
    </div>
  );
}

/**
 * The whole WhatsApp admin inside the admin console's right panel. The tab is kept in ?wa=<slug>
 * (same slugs as /whatsapp-admin/<slug>) and a fundraiser application in ?waApp=<id>.
 * The console shows this section only to people holding WHATSAPP, the permission the
 * backend checks on every /api/v1/admin/whatsapp call.
 */
export function WhatsAppConsoleSection() {
  const [view, setViewState] = useState<WhatsAppAdminView>(() => WA_VIEW_OF[readUrlParam("wa")] ?? "inbox");
  const [fundraiserId, setFundraiserId] = useState<number | null>(() => {
    const id = readUrlParam("waApp");
    return /^\d+$/.test(id) ? Number(id) : null;
  });
  const setView = (v: WhatsAppAdminView) => {
    setViewState(v);
    setFundraiserId(null);
    writeUrlParams({ wa: WA_SLUG[v], waApp: null }, "push");
  };
  const openFundraiser = (id: number) => {
    setViewState("fundraisers");
    setFundraiserId(id);
    writeUrlParams({ wa: WA_SLUG.fundraisers, waApp: String(id) }, "push");
  };
  useWhatsAppHumanAlert(() => setView("human"));
  useWhatsAppMessageAlert(view === "inbox", () => setView("inbox"));
  // The bell's WhatsApp notice, clicked while another WhatsApp tab is open.
  const toInbox = useRef(() => {});
  useEffect(() => { toInbox.current = () => setView("inbox"); });
  useEffect(() => {
    const open = () => toInbox.current();
    window.addEventListener("ck-open-whatsapp-inbox", open);
    return () => window.removeEventListener("ck-open-whatsapp-inbox", open);
  }, []);
  const counts = useWhatsAppBadges(view, 0);

  return (
    <div className="wa-admin wa-embedded">
      <nav className="wa-tabs" aria-label="WhatsApp admin">
        {WA_ORDER.map((id) => {
          const Icon = WA_PAGES[id].icon;
          const badge = id === view ? undefined : counts[id];
          return (
            <button key={id} type="button" className="wa-tab" aria-current={id === view ? "page" : undefined} onClick={() => setView(id)}>
              <Icon className="size-4" aria-hidden />
              {WA_PAGES[id].label}
              {!!badge && <span className="wa-rail-badge wa-tab-badge">{badge > 99 ? "99+" : badge}</span>}
            </button>
          );
        })}
      </nav>
      <WhatsAppViewContent view={view} setView={setView} fundraiserId={view === "fundraisers" ? fundraiserId : null}
        onBackFromFundraiser={() => setView("fundraisers")} onOpenFundraiser={openFundraiser} embedded />
    </div>
  );
}
