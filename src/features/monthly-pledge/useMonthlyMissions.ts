"use client";

import { useEffect, useState } from "react";
import { monthlyMissions, type MonthlyMission } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import { toMission, type Mission } from "./missionData";

/** Live and paused missions. Empty while loading and if it fails: donors never see a cause that is not live. */
export type MissionsState = { status: "loading" | "ready" | "error"; missions: Mission[] };

// One fetch per page visit, shared by the hero, the cards and the pledge form.
let cache: Promise<MonthlyMission[]> | null = null;
const load = () => (FEATURES.sahas ? (cache ??= monthlyMissions.list().catch((e) => { cache = null; throw e; })) : Promise.resolve([]));

export function useMonthlyMissions(): MissionsState {
  const [state, setState] = useState<MissionsState>({ status: "loading", missions: [] });
  useEffect(() => {
    let live = true;
    load().then((list) => live && setState({ status: "ready", missions: list.map(toMission) }))
      .catch(() => live && setState({ status: "error", missions: [] }));
    return () => { live = false; };
  }, []);
  return state;
}
