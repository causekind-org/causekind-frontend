"use client";

import { useEffect, useState } from "react";
import { sahasCampaigns, type SahasCampaignDetail } from "@/lib/api";
import { FEATURES } from "@/lib/features";

// One fetch per page visit.
let cache: Promise<SahasCampaignDetail[]> | null = null;

function load(): Promise<SahasCampaignDetail[]> {
  if (!FEATURES.sahas) return Promise.resolve([]);
  cache ??= sahasCampaigns.live().then(async (live) => {
    const details = await Promise.all(live.filter((c) => c.collectsMoney).map((c) => sahasCampaigns.detail(c.slug).catch(() => null)));
    return details.filter((d): d is SahasCampaignDetail => !!d);
  }).catch((e) => { cache = null; throw e; });
  return cache;
}

/**
 * Only for a donor's own pledge that was started on a CauseKind Campaign, before monthly missions
 * (2026-12-24). No pledge page uses it. Empty while loading, when not `wanted`, or if it fails.
 */
export function useMonthlyCampaigns(wanted: boolean): SahasCampaignDetail[] {
  const [list, setList] = useState<SahasCampaignDetail[]>([]);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    load().then((d) => live && setList(d)).catch(() => {});
    return () => { live = false; };
  }, [wanted]);
  return list;
}
