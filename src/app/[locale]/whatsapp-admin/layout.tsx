"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { adminGetMyPermissions } from "@/lib/api";
import { WhatsAppAdminLogin } from "./WhatsAppAdminLogin";
import "@/styles/staff-console.css";

/**
 * Guard for the WhatsApp admin (/whatsapp-admin). Same accounts as /admin (ADMIN, SUPER_ADMIN),
 * but only those holding WHATSAPP. The backend's AdminCapabilityFilter
 * enforces the same rule on every /api/v1/admin/whatsapp call, so this only spares
 * staff a page of 403s.
 */
export default function WhatsAppAdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, logout } = useAuth();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";

  useEffect(() => {
    setAllowed(null);
    if (isLoading || !user) return;
    if (!isAdmin) { setAllowed(false); return; }
    adminGetMyPermissions()
      .then((p) => setAllowed(p.WHATSAPP !== false))
      .catch(() => setAllowed(false));
  }, [user, isLoading, isAdmin]);

  if (!isLoading && !user) return <WhatsAppAdminLogin />;

  if (allowed === false) {
    return (
      <div className="ck-staff flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white/85">
        <p>This account cannot use WhatsApp admin. Sign in with the WhatsApp admin login your super admin gave you.</p>
        <button type="button" onClick={logout} className="font-semibold text-white underline underline-offset-2">Sign out</button>
      </div>
    );
  }

  if (isLoading || !user || allowed === null) {
    return (
      <div className="ck-staff flex min-h-screen items-center justify-center">
        <Loader2 className="size-8 animate-spin text-white/80" />
      </div>
    );
  }

  return <>{children}</>;
}
