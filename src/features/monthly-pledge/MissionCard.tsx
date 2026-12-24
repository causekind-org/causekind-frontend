"use client";

import { ArrowRight } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import type { Mission } from "./missionData";
import type { MissionsState } from "./useMonthlyMissions";
import p from "./pledgeSite.module.css";

/** One mission: its photo and its line. */
export function MissionCard({ mission, status }: { mission: Mission; status: MissionsState["status"] }) {
  const image = resolveMediaUrl(mission.image);
  return (
    <Link href={`/monthly-pledge/${mission.slug}`} className={p.mission}>
      {/* eslint-disable-next-line @next/next/no-img-element -- cause photo */}
      {image && <img src={image} alt="" loading="lazy" />}
      <span className={p.missionShade} aria-hidden="true" />
      <span className={p.missionBody}>
        <b><LandingText>{mission.title}</LandingText></b>
        {mission.headline !== mission.title && <span className={p.missionLine}><LandingText>{mission.headline}</LandingText></span>}
        <span className={p.missionFoot}>
          <span>{status !== "ready" ? <LandingText>See this mission</LandingText>
            : <LandingText>{mission.state === "open" ? "Give monthly" : "New pledges are paused"}</LandingText>}</span>
          <ArrowRight size={20} aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}
