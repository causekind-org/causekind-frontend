"use client";

import { useState, type CSSProperties } from "react";
import { AdminStatusTabs } from "@/components/admin/AdminStatusTabs";
import { WhatsAppItemDonationsPanel } from "./WhatsAppItemDonationsPanel";
import { WhatsAppMatchingPanel } from "./WhatsAppMatchingPanel";

/** The WhatsApp admin is pink; here the same screens use the main admin's blue. */
const COLOURS = {
  "--wa-line": "#e5e7eb", "--wa-soft": "#f5f8fc", "--wa-picked": "#e3edf9", "--wa-assign": "#b9cde6", "--wa-accent": "#1e3a60",
} as CSSProperties;

/**
 * "CauseKind inventory" in the main admin (owner, 2026-12-19): the same items and matches as in the
 * WhatsApp admin, so there is one stock and one list, opened from either place.
 */
export function InventoryAdminPanel() {
  const [view, setView] = useState(0);
  return (
    <div style={COLOURS} className="space-y-5">
      <AdminStatusTabs label="CauseKind inventory" options={[{ label: "Matching" }, { label: "Items" }]} selected={view} onSelect={setView} />
      {view === 0 ? <WhatsAppMatchingPanel inventoryOnly /> : <WhatsAppItemDonationsPanel inventoryOnly />}
    </div>
  );
}
