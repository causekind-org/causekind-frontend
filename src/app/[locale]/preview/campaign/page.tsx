import type { Metadata } from "next";
import CampaignPreviewClient from "./CampaignPreviewClient";

/** The admin's live phone preview of a campaign page (never a public page). */
export const metadata: Metadata = { title: "Campaign preview", robots: { index: false, follow: false } };

export default function CampaignPreviewPage() {
  return <CampaignPreviewClient />;
}
