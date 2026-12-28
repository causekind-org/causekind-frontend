"use client";

import { useEffect, useState } from "react";
import { CalendarClock, LayoutDashboard, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { adminGetMyPermissions, crmWhatsAppSummary, type WhatsAppHumanSummary } from "@/lib/api";
import { useWhatsAppHumanAlert } from "@/features/whatsapp-admin/useWhatsAppHumanAlert";
import { readUrlParam, writeUrlParams } from "@/components/admin/adminUrlState";
import { CrmContactsPanel } from "./CrmContactsPanel";
import { CrmWorkSummary } from "./CrmWorkSummary";
import { CrmWhatsAppPanel } from "./CrmWhatsAppPanel";
import { CrmLeadsPanel } from "./CrmLeadsPanel";

/**
 * The CRM's pages, shared by the standalone /crm portal and the CRM section of the admin console
 * (owner, 2026-12-24). The console shows the section only to people holding CRM_ACCESS, the
 * permission the backend checks on every /api/v1/admin/crm call.
 */
export type CrmView = "overview" | "contacts" | "followups";

export const CRM_MENU: { id: CrmView; label: string; icon: typeof Users }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "contacts", label: "Contacts", icon: Users },
  { id: "followups", label: "Follow-ups and report", icon: CalendarClock },
];

const SOURCE_TABS = [["", "All sources"], ["website", "Website"], ["whatsapp", "WhatsApp"]] as const;

/** `opened` counts how often the alert's Open was pressed: each time the call-back requests show. */
type CrmHumanCalls = WhatsAppHumanSummary & { opened: number };

/** Sound, message and number for "Talk to a human" on WhatsApp, on every CRM page (owner, 2026-12-28). */
export function useCrmHumanCalls(setView: (view: CrmView) => void): CrmHumanCalls {
  const [opened, setOpened] = useState(0);
  const summary = useWhatsAppHumanAlert(() => { setOpened((n) => n + 1); setView("contacts"); }, crmWhatsAppSummary);
  return { ...summary, opened };
}

function WaitingBadge({ count }: { count: number }) {
  if (!count) return null;
  return <span className="ml-1 rounded-full bg-[#b42318] px-1.5 text-xs font-bold leading-5 text-white" aria-label={`${count} waiting for a call`}>{count}</span>;
}

/** The call list, narrowed by where people came from. WhatsApp also holds the "Talk to a human" call-backs. */
function ContactsTab({ canManage, calls }: { canManage: boolean; calls: CrmHumanCalls }) {
  const [source, setSource] = useState<(typeof SOURCE_TABS)[number][0]>(calls.opened ? "whatsapp" : "");
  const [callbacks, setCallbacks] = useState(true);
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Source" className="flex flex-wrap gap-2">
        {SOURCE_TABS.map(([id, label]) => (
          <Button key={label} size="sm" variant={source === id ? "default" : "outline"} onClick={() => setSource(id)}>
            {label}{id === "whatsapp" && <WaitingBadge count={calls.open} />}
          </Button>
        ))}
      </div>
      {source === "whatsapp" && (
        <div className="flex gap-2 border-t pt-3">
          <Button size="sm" variant={callbacks ? "secondary" : "ghost"} onClick={() => setCallbacks(true)}>Call-back requests<WaitingBadge count={calls.open} /></Button>
          <Button size="sm" variant={callbacks ? "ghost" : "secondary"} onClick={() => setCallbacks(false)}>WhatsApp contacts</Button>
        </div>
      )}
      {source === "whatsapp" && callbacks
        ? <CrmWhatsAppPanel latestAt={calls.latestAt} />
        : <CrmContactsPanel key={source} source={source || undefined} canManage={canManage} />}
    </div>
  );
}

/** Whether this person may manage the CRM (reassign, edit others' work): super admins and CRM_MANAGE. */
export function useCrmManager() {
  const { user } = useAuth();
  const [canManage, setCanManage] = useState(false);
  useEffect(() => {
    adminGetMyPermissions().then((p) => setCanManage(p.CRM_MANAGE === true)).catch(() => {});
  }, []);
  return user?.role === "SUPER_ADMIN" || canManage;
}

export function crmDescription(view: CrmView) {
  return view === "overview" ? "Accounts, guest donors and WhatsApp chats in one list, newest first, with where they came from."
    : view === "contacts" ? "Donors and donees to call, with their call history and notes."
    : "Follow-ups that are due, and the calling report.";
}

/** One CRM page's content. */
export function CrmViewContent({ view, manager, calls }: { view: CrmView; manager: boolean; calls: CrmHumanCalls }) {
  return (
    <>
      {view === "overview" && <CrmLeadsPanel />}
      {view === "contacts" && <ContactsTab key={calls.opened} canManage={manager} calls={calls} />}
      {view === "followups" && <CrmWorkSummary canManage={manager} refreshKey={0} onChanged={() => {}} />}
    </>
  );
}

const CRM_VIEWS = new Set<string>(["overview", "contacts", "followups"]);

/** The whole CRM inside the admin console's right panel; the page is kept in ?crm=. */
export function CrmConsoleSection() {
  const manager = useCrmManager();
  const [view, setViewState] = useState<CrmView>(() => {
    const v = readUrlParam("crm");
    return CRM_VIEWS.has(v) ? (v as CrmView) : "overview";
  });
  const setView = (v: CrmView) => { setViewState(v); writeUrlParams({ crm: v }, "push"); };
  const calls = useCrmHumanCalls(setView);
  return (
    <div className="w-full space-y-4">
      <div role="tablist" aria-label="CRM" className="flex flex-wrap gap-2">
        {CRM_MENU.map((m) => (
          <Button key={m.id} role="tab" aria-selected={m.id === view} size="sm" variant={m.id === view ? "default" : "outline"} onClick={() => setView(m.id)}>
            <m.icon className="size-4" aria-hidden /> {m.label}{m.id === "contacts" && <WaitingBadge count={calls.open} />}
          </Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{crmDescription(view)}</p>
      <CrmViewContent view={view} manager={manager} calls={calls} />
    </div>
  );
}
