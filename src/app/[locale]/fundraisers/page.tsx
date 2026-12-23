import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import Link from "@/components/AppLink";
import { FEATURES } from "@/lib/features";
import { SahasIntroCard } from "@/features/sahas/SahasIntroCard";
import { UiText } from "@/components/UiText";
import FundraisersClient from "./FundraisersClient";

// Server wrapper so the page has its own title, description and canonical;
// the page itself is unchanged in FundraisersClient.
export const metadata: Metadata = {
  title: "Verified Fundraisers in India",
  description: "Support fundraisers on CauseKind. Each one is reviewed by the CauseKind team before it goes live.",
  alternates: { canonical: "/fundraisers" },
};

export default async function FundraisersPage({ params }: { params: Promise<{ locale: string }> }) {
  // Without this the server-rendered card below is always English.
  setRequestLocale((await params).locale);
  // Server-rendered explainer (owner-approved text, 23 Nov 2026), translated through
  // <UiText> (UI audit: it stayed English in Marathi), shown under
  // the page header in the same card as /sahas. Only while fundraising is on.
  const intro = FEATURES.fundraising ? (
    <SahasIntroCard heading={{ id: "fundraisers-how-heading", text: <UiText>How fundraisers on CauseKind work</UiText> }}>
      <p>
        <UiText>A fundraiser collects money for one person in need, for example for treatment, school fees or an emergency at home. Before anyone can see a fundraiser, our team checks it and the papers that prove the need.</UiText>
      </p>
      <p>
        <UiText>The amount on each card only counts money that has really been paid, so what you see is true. No one can pay to show their fundraiser first.</UiText>
      </p>
      <p>
        <UiText>You can see every fundraiser you gave to under &ldquo;Your fundraiser donations&rdquo;. If something looks wrong, use the report button on the fundraiser&apos;s page and our team will check it. You can see what happened to your report under &ldquo;Your reports&rdquo;.</UiText>
      </p>
      <p>
        <UiText>Want to give a thing instead of money? Many people near you have asked for things they need, and our team checks every request.</UiText>{" "}
        <Link href="/requests" className="font-semibold text-[#6f2c0a] underline underline-offset-2 dark:text-[#e07b3a]"><UiText>See what people need</UiText></Link>{" "}
        <UiText>and give it to them in person.</UiText>
      </p>
    </SahasIntroCard>
  ) : null;
  return <FundraisersClient intro={intro} />;
}
