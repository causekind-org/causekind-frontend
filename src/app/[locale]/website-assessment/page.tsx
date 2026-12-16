import type { Metadata } from "next";
import { CandidateWorkspace } from "@/features/website-assessment/candidate/CandidateWorkspace";

export const metadata: Metadata = {
  title: "Website assessment",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** A candidate's private assessment. No login: the link's #token authorises it. */
export default function Page() {
  return <CandidateWorkspace />;
}
