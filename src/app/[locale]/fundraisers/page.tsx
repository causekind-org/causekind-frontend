import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { FEATURES } from "@/lib/features";
import { SahasIntroCard } from "@/features/sahas/SahasIntroCard";
import FundraisersClient from "./FundraisersClient";

// Server wrapper so the page has its own title, description and canonical;
// the page itself is unchanged in FundraisersClient.
export const metadata: Metadata = {
  title: "Verified Fundraisers in India",
  description: "Support fundraisers on CauseKind. Each one is reviewed by the CauseKind team before it goes live.",
  alternates: { canonical: "/fundraisers" },
};

export default function FundraisersPage() {
  // Server-rendered explainer (owner-approved text, 23 Nov 2026), shown under
  // the page header in the same card as /sahas. Only while fundraising is on.
  const intro = FEATURES.fundraising ? (
    <SahasIntroCard heading={{ id: "fundraisers-how-heading", text: "How fundraisers on CauseKind work" }}>
      <p>
        A fundraiser collects money for one person in need, for example for treatment, school fees or an emergency at home. Before anyone can see a fundraiser, our team checks it and the papers that prove the need.
      </p>
      <p>
        The amount on each card only counts money that has really been paid, so what you see is true. No one can pay to show their fundraiser first.
      </p>
      <p>
        You can see every fundraiser you gave to under &ldquo;Your fundraiser donations&rdquo;. If something looks wrong, use the report button on the fundraiser&apos;s page and our team will check it. You can see what happened to your report under &ldquo;Your reports&rdquo;.
      </p>
      <p>
        Want to give a thing instead of money? Many people near you have asked for things they need, and our team checks every request. <Link href="/requests" className="font-semibold text-[#6f2c0a] underline underline-offset-2 dark:text-[#e07b3a]">See what people need</Link> and give it to them in person.
      </p>
    </SahasIntroCard>
  ) : null;
  return <FundraisersClient intro={intro} />;
}
