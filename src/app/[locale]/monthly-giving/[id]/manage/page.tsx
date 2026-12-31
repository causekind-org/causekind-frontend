"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { PledgeTrail } from "@/features/monthly-pledge/PledgeTrail";

/** Older links to the manage page: the same pledge page, with managing already open. */
function Manage() {
  const { id } = useParams<{ id: string }>();
  return <PledgeTrail id={Number(id)} token={useSearchParams().get("t")} manage />;
}

export default function Page() {
  return <Suspense fallback={null}><Manage /></Suspense>;
}
