"use client";

import { useEffect, useState } from "react";
import { sahasCampaigns, type SahasCampaignCard, type SahasCampaignDetail } from "@/lib/api";
import { FEATURES } from "@/lib/features";

export type MonthlyCampaigns = {
  campaigns: SahasCampaignCard[];
  /** Campaign slug → admin category, used to pin a campaign to a cause. */
  categories: Record<string, string | null>;
  /** slug → numeric id the monthly endpoint takes. */
  ids: Record<string, number>;
  /** slug → the public detail (updates, gallery, tiers, donor count), already fetched for the ids. */
  details: Record<string, SahasCampaignDetail>;
};
type State = { status: "loading" } | { status: "ready"; data: MonthlyCampaigns } | { status: "error" };

// One fetch per page visit, shared by the hero, the cards and the checkout.
let cache: Promise<MonthlyCampaigns> | null = null;

function load(): Promise<MonthlyCampaigns> {
  if (!FEATURES.sahas) return Promise.resolve({ campaigns: [], categories: {}, ids: {}, details: {} });
  cache ??= sahasCampaigns.live().then(async (live) => {
    const money = live.filter((c) => c.collectsMoney && c.moneyOpen);
    // Only the category and id live on the detail; money campaigns are few, so ask in parallel.
    const details = await Promise.all(money.map((c) => sahasCampaigns.detail(c.slug).catch(() => null)));
    const categories: Record<string, string | null> = {};
    const ids: Record<string, number> = {};
    const byslug: Record<string, SahasCampaignDetail> = {};
    money.forEach((c, i) => {
      const d = details[i];
      if (d) { categories[c.slug] = d.category; ids[c.slug] = d.campaignId; byslug[c.slug] = d; }
    });
    return { campaigns: money.filter((c) => ids[c.slug] !== undefined), categories, ids, details: byslug };
  }).catch((e) => { cache = null; throw e; });
  return cache;
}

export function useMonthlyCampaigns(): State {
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    let live = true;
    load().then((data) => live && setState({ status: "ready", data })).catch(() => live && setState({ status: "error" }));
    return () => { live = false; };
  }, []);
  return state;
}
