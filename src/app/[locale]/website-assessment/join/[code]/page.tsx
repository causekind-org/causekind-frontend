import type { Metadata } from "next";
import { JoinPage } from "@/features/website-assessment/candidate/JoinPage";

export const metadata: Metadata = {
  title: "Join a website assessment",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** The public page behind a sign-up link that staff share with candidates. */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <JoinPage code={code} />;
}
