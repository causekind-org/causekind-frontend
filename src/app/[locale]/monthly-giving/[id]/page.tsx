"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { PledgeTrail } from "@/features/monthly-pledge/PledgeTrail";

/** The monthly trail. Guests open it from the emailed link (?t=token); signed-in donors from My monthly giving. */
function Trail() {
  const { id } = useParams<{ id: string }>();
  return <PledgeTrail id={Number(id)} token={useSearchParams().get("t")} />;
}

export default function Page() {
  return <Suspense fallback={null}><Trail /></Suspense>;
}
