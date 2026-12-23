"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { PledgeManage } from "@/features/monthly-pledge/PledgeTrail";

/** Manage one pledge: pause, start again or stop. Same private link (?t=) or a signed-in account. */
function Manage() {
  const { id } = useParams<{ id: string }>();
  return <PledgeManage id={Number(id)} token={useSearchParams().get("t")} />;
}

export default function Page() {
  return <Suspense fallback={null}><Manage /></Suspense>;
}
