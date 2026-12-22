"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { SahasLogo } from "@/components/money-donation/SahasLogo";
import { SAHAS_NAME } from "./sahasUi";

/** A card in the "Other Campaigns" row. */
export type OtherTile = {
  key: string; href: string; title: string | null; image: string | null; alt: string | null;
  meta: string; raised: number; target: number | null;
};

/**
 * What differs between the pages that share the campaign page layout (owner, 2026-12-18: the
 * fundraiser page looks exactly like the CauseKind campaign page): who runs it, where its links
 * go, the trust wording, and any sections only that kind of page has. The default is a CauseKind
 * campaign run by Sahas Charitable Trust, so the campaign pages need no provider.
 */
export type CampaignKind = {
  organiser: string;
  logo: ReactNode;
  listHref: string;
  listLabel: string;
  pageHref: (slug: string) => string;
  donateHref: (slug: string, amount?: number) => string;
  /** Middle and last items of the trust strip under Donate Now; a null last item is left out. */
  trustRun: string;
  trustReceipt: string | null;
  /** The sentence after "Counts confirmed payments only. Platform fee…" under the donate card. */
  feeNote: string;
  platformFeePercent: number;
  othersTitle: string;
  /** The other campaigns to suggest; null means the CauseKind campaigns. */
  loadOthers: ((exclude: string) => Promise<OtherTile[]>) | null;
  /** Extra tiles at the end of the Details tab, and of Why Trust Us. */
  extraDetails?: ReactNode;
  extraTrust?: ReactNode;
  /**
   * A page's own tabs instead of Details / Impact / Why Trust Us, what sits right after them, and
   * the full-width band below the page instead of Other Campaigns and the FAQ (the fundraiser page,
   * owner 2026-12-18: Story and Updates, then a trust section, then other causes and the FAQ).
   */
  sections?: {
    tabs: { value: string; label: string; icon: LucideIcon; content: ReactNode }[];
    afterTabs: ReactNode;
    band: ReactNode;
  };
};

export const SAHAS_KIND: CampaignKind = {
  organiser: SAHAS_NAME,
  logo: <SahasLogo size={34} />,
  listHref: "/sahas",
  listLabel: "CauseKind Campaigns",
  pageHref: (slug) => `/sahas/${slug}`,
  donateHref: (slug, amount) => `/sahas/${slug}/donate${amount ? `?amount=${amount}` : ""}`,
  trustRun: "Run by Sahas Charitable Trust",
  trustReceipt: "80G receipt available",
  feeNote: "The rest goes to this campaign, through Sahas Charitable Trust.",
  platformFeePercent: 5,
  othersTitle: "Other Campaigns",
  loadOthers: null,
};

const Kind = createContext<CampaignKind>(SAHAS_KIND);
export const CampaignKindProvider = Kind.Provider;
export const useCampaignKind = () => useContext(Kind);
