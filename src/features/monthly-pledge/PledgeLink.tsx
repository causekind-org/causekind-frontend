"use client";

import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { liveOnly } from "./missionData";
import { useMonthlyMissions } from "./useMonthlyMissions";

/** The home page's way into monthly giving. Not there until an admin has a mission live (owner, 2026-12-24). */
export function PledgeLink({ className }: { className?: string }) {
  if (liveOnly(useMonthlyMissions().missions).length === 0) return null;
  return <Link href="/monthly-pledge" className={className}><LandingText>Pledge monthly for a cause</LandingText></Link>;
}
