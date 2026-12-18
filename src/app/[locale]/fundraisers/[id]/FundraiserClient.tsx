"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "@/components/AppLink";
import { FEATURES } from "@/lib/features";
import { fundraisers, type FundraiserDetail } from "@/lib/api";
import { PageSkeleton } from "@/components/skeletons";
import { FundraiserPoster } from "@/features/fundraising/FundraiserPoster";
import { serif } from "@/features/sahas/sahasUi";
import { UiText } from "@/components/UiText";

/**
 * The public fundraiser page. Since 2026-12-18 it uses the CauseKind campaign page layout
 * (owner: "exactly like the campaign page"); see FundraiserPoster.
 */
export default function FundraiserPage() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<FundraiserDetail | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => { if (FEATURES.fundraising) fundraisers.detail(Number(id)).then(setD).catch(() => setMissing(true)); }, [id]);

  if (!FEATURES.fundraising || missing) {
    return (
      <div className="min-h-[60vh] bg-[#FBF7F2] px-4 py-16 dark:bg-zinc-950">
        <div className="mx-auto max-w-md text-center">
          <h1 className={`${serif} text-2xl`}><UiText>This fundraiser isn&apos;t available</UiText></h1>
          <Link href="/fundraisers" className="mt-4 inline-block font-semibold text-[#b04a15]"><UiText>See other fundraisers</UiText></Link>
        </div>
      </div>
    );
  }
  if (!d) return <PageSkeleton><div className="h-96" /></PageSkeleton>;
  return <FundraiserPoster d={d} />;
}
