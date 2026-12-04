"use client";

import { useState } from "react";
import Link from "next/link";
import { Box, FileText, Inbox, LayoutDashboard, ListChecks, ScrollText } from "lucide-react";
import { StaffShell, StaffNavGroup, StaffNavItem, StaffTopbarTitle } from "@/components/staff/StaffShell";
import { PageHeader } from "@/components/staff/primitives";
import { useAuth } from "@/hooks/useAuth";
import { WhatsAppOverviewPanel, type WhatsAppAdminView } from "@/features/whatsapp-admin/WhatsAppOverviewPanel";
import { WhatsAppInboxPanel } from "@/features/whatsapp-admin/WhatsAppInboxPanel";
import { WhatsAppItemDonationsPanel } from "@/features/whatsapp-admin/WhatsAppItemDonationsPanel";
import { WhatsAppMessageLogPanel } from "@/features/whatsapp-admin/WhatsAppMessageLogPanel";
import { WhatsAppTemplatesPanel } from "@/features/whatsapp-admin/WhatsAppTemplatesPanel";
import { WhatsAppConsentPanel } from "@/features/whatsapp-admin/WhatsAppConsentPanel";

const MENU: { id: WhatsAppAdminView; label: string; icon: typeof Inbox; description: string }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, description: "Today's numbers and whether WhatsApp is set up." },
  { id: "inbox", label: "Inbox", icon: Inbox, description: "Chats with the CauseKind number. Reply within the 24-hour window." },
  { id: "items", label: "Item donations", icon: Box, description: "Items offered on WhatsApp, waiting for the team." },
  { id: "messages", label: "Message log", icon: ScrollText, description: "Every message we sent, with delivery status." },
  { id: "templates", label: "Templates", icon: FileText, description: "Our 12 approved templates and how they are doing." },
  { id: "consent", label: "Consent", icon: ListChecks, description: "Who agreed to WhatsApp updates, and who said STOP." },
];

/** WhatsApp admin at /whatsapp-admin (the layout checks sign-in and the WHATSAPP permission). */
export default function WhatsAppAdminPage() {
  const { user, logout } = useAuth();
  const [view, setView] = useState<WhatsAppAdminView>("overview");
  const current = MENU.find((m) => m.id === view)!;
  const isSuperAdmin = user?.role === "SUPER_ADMIN";

  return (
    <StaffShell
      consoleLabel="WhatsApp admin"
      email={user?.email ?? ""}
      onSignOut={logout}
      nav={
        <StaffNavGroup title="WhatsApp">
          {MENU.map((m) => (
            <StaffNavItem key={m.id} label={m.label} icon={m.icon} active={m.id === view} onClick={() => setView(m.id)} />
          ))}
        </StaffNavGroup>
      }
      topbarStart={<StaffTopbarTitle label={current.label} hint="CauseKind WhatsApp" />}
      topbarEnd={isSuperAdmin ? (
        <Link href="/super-admin"
          className="inline-flex h-10 items-center rounded-full border border-white/20 bg-white/10 px-4 text-[13px] font-semibold text-white hover:bg-white/15">
          Super Admin
        </Link>
      ) : undefined}
    >
      <div className="w-full max-w-6xl">
        <PageHeader title={current.label} description={current.description} />
        {view === "overview" && <WhatsAppOverviewPanel onOpen={setView} />}
        {view === "inbox" && <WhatsAppInboxPanel />}
        {view === "items" && <WhatsAppItemDonationsPanel />}
        {view === "messages" && <WhatsAppMessageLogPanel isSuperAdmin={isSuperAdmin} />}
        {view === "templates" && <WhatsAppTemplatesPanel isSuperAdmin={isSuperAdmin} />}
        {view === "consent" && <WhatsAppConsentPanel />}
      </div>
    </StaffShell>
  );
}
