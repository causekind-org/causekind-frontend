"use client";

import { useState } from "react";
import Link from "next/link";
import { StaffShell, StaffNavGroup, StaffNavItem, StaffTopbarTitle } from "@/components/staff/StaffShell";
import { PageHeader } from "@/components/staff/primitives";
import { useAuth } from "@/hooks/useAuth";
import { CRM_MENU, CrmViewContent, crmDescription, useCrmHumanCalls, useCrmManager, type CrmView } from "@/features/crm/CrmConsole";

/** The staff CRM portal. Uses the same StaffShell frame and theme as Admin / Super Admin (2026-11-20). */
export default function CrmPortalPage() {
  const { user, logout } = useAuth();
  const [view, setView] = useState<CrmView>("overview");
  const manager = useCrmManager();
  const calls = useCrmHumanCalls(setView);

  const current = CRM_MENU.find((m) => m.id === view)!;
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
          {CRM_MENU.map((m) => (
            <StaffNavItem key={m.id} label={m.label} icon={m.icon} active={m.id === view} onClick={() => setView(m.id)}
              count={m.id === "contacts" ? calls.open : undefined} countTone="danger" />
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
        <PageHeader title={current.label} description={crmDescription(view)} />
        <CrmViewContent view={view} manager={manager} calls={calls} />
      </div>
    </StaffShell>
  );
}
