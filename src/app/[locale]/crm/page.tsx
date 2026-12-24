"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, LayoutDashboard, Users } from "lucide-react";
import { StaffShell, StaffNavGroup, StaffNavItem, StaffTopbarTitle } from "@/components/staff/StaffShell";
import { PageHeader } from "@/components/staff/primitives";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { adminGetMyPermissions } from "@/lib/api";
import { CrmContactsPanel } from "@/features/crm/CrmContactsPanel";
import { CrmWorkSummary } from "@/features/crm/CrmWorkSummary";
import { CrmWhatsAppPanel } from "@/features/crm/CrmWhatsAppPanel";
import { CrmLeadsPanel } from "@/features/crm/CrmLeadsPanel";

type View = "overview" | "contacts" | "followups";

const MENU: { id: View; label: string; icon: typeof Users }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "contacts", label: "Contacts", icon: Users },
  { id: "followups", label: "Follow-ups and report", icon: CalendarClock },
];

const SOURCE_TABS = [["", "All sources"], ["website", "Website"], ["whatsapp", "WhatsApp"]] as const;

/** The call list, narrowed by where people came from. WhatsApp also holds the "Talk to a human" call-backs. */
function ContactsTab({ canManage }: { canManage: boolean }) {
  const [source, setSource] = useState<(typeof SOURCE_TABS)[number][0]>("");
  const [callbacks, setCallbacks] = useState(true);
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Source" className="flex flex-wrap gap-2">
        {SOURCE_TABS.map(([id, label]) => (
          <Button key={label} size="sm" variant={source === id ? "default" : "outline"} onClick={() => setSource(id)}>{label}</Button>
        ))}
      </div>
      {source === "whatsapp" && (
        <div className="flex gap-2 border-t pt-3">
          <Button size="sm" variant={callbacks ? "secondary" : "ghost"} onClick={() => setCallbacks(true)}>Call-back requests</Button>
          <Button size="sm" variant={callbacks ? "ghost" : "secondary"} onClick={() => setCallbacks(false)}>WhatsApp contacts</Button>
        </div>
      )}
      {source === "whatsapp" && callbacks
        ? <CrmWhatsAppPanel />
        : <CrmContactsPanel key={source} source={source || undefined} canManage={canManage} />}
    </div>
  );
}

/** The staff CRM portal. Uses the same StaffShell frame and theme as Admin / Super Admin (2026-11-20). */
export default function CrmPortalPage() {
  const { user, logout } = useAuth();
  const [view, setView] = useState<View>("overview");
  const [canManage, setCanManage] = useState(false);

  useEffect(() => {
    adminGetMyPermissions().then((p) => setCanManage(p.CRM_MANAGE === true)).catch(() => {});
  }, []);

  const current = MENU.find((m) => m.id === view)!;
  const manager = user?.role === "SUPER_ADMIN" || canManage;
  // CRM-only logins have no admin console (admin/layout.tsx sends them back here).
  const hasConsole = !!user && !user.email?.endsWith("@crm.causekind");

  return (
    <StaffShell
      compact
      consoleLabel="CRM"
      email={user?.email ?? ""}
      onSignOut={logout}
      nav={
        <StaffNavGroup title="Calls">
          {MENU.map((m) => (
            <StaffNavItem key={m.id} label={m.label} icon={m.icon} active={m.id === view} onClick={() => setView(m.id)} />
          ))}
        </StaffNavGroup>
      }
      topbarStart={<StaffTopbarTitle label={current.label} hint="CauseKind CRM" />}
      topbarEnd={hasConsole ? (
        <Link href="/admin/dashboard"
          className="inline-flex h-8 items-center rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/15">
          {user?.role === "SUPER_ADMIN" ? "Super Admin" : "Admin"}
        </Link>
      ) : undefined}
    >
      <div className="w-full max-w-6xl">
        <PageHeader title={current.label}
          description={view === "overview" ? "Accounts, guest donors and WhatsApp chats in one list, newest first, with where they came from."
            : view === "contacts" ? "Donors and donees to call, with their call history and notes."
            : "Follow-ups that are due, and the calling report."} />
        {view === "overview" && <CrmLeadsPanel />}
        {view === "contacts" && <ContactsTab canManage={manager} />}
        {view === "followups" && <CrmWorkSummary canManage={manager} refreshKey={0} onChanged={() => {}} />}
      </div>
    </StaffShell>
  );
}
