"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AdminFrEmbedContext } from "@/features/fundraising/adminLink";
import AdminFundraisingReviewPage from "@/app/[locale]/admin/fundraising/[id]/page";

/**
 * The full fundraiser application, shown inside the WhatsApp admin (2026-12-09). /admin/... pages send a
 * super admin back to /super-admin, so the website's review page is embedded here instead.
 */
export function WhatsAppFundraiserApplication({ id, onBack, onOpen }: { id: number; onBack: () => void; onOpen?: (id: number) => void }) {
  const router = useRouter();
  // Links between fundraising admin pages: another application stays here; anything else opens normally.
  const go = (href: string) => {
    const m = href.match(/^\/admin\/fundraising\/(\d+)$/);
    if (m && onOpen) { onOpen(Number(m[1])); return; }
    router.push(m ? `/whatsapp-admin/fundraisers/${m[1]}` : href);
  };
  return (
    <div className="space-y-4">
      <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="size-4" /> All fundraisers</Button>
      <AdminFrEmbedContext.Provider value={{ go, params: { id: String(id) } }}>
        <AdminFundraisingReviewPage />
      </AdminFrEmbedContext.Provider>
    </div>
  );
}
