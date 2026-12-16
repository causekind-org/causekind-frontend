import type { Metadata } from "next";
import { TermsPage } from "@/features/website-assessment/candidate/TermsPage";

export const metadata: Metadata = {
  title: "Website assessment: participation terms",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <TermsPage />;
}
