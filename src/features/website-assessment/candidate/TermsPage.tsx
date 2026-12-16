"use client";

import { useEffect, useState } from "react";
import { candidateApi } from "../api";
import { CandidateShell } from "./CandidateShell";
import { ParticipationTerms } from "./CandidateShell";

/** The terms on their own page, with the version the server records on acceptance. */
export function TermsPage() {
  const [version, setVersion] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    candidateApi.options("QA").then(o => setVersion(o.termsVersion)).catch(() => setFailed(true));
  }, []);
  return (
    <CandidateShell>
      <h1 className="mb-4 text-2xl font-bold">Website assessment: participation terms</h1>
      <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
        {version ? <ParticipationTerms version={version} />
          : failed ? <p className="text-sm text-red-700">We couldn&apos;t load the terms. Refresh to try again.</p>
          : <p className="text-sm text-stone-500">Loading…</p>}
      </section>
    </CandidateShell>
  );
}
