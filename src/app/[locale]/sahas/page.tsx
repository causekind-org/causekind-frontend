import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import SahasHubClient from "./SahasHubClient";
import { SahasIntroCard } from "@/features/sahas/SahasIntroCard";
import { UiText } from "@/components/UiText";
import { sahasCampaigns } from "@/lib/api";
import { FEATURES } from "@/lib/features";

// Server wrapper so the page has its own title, description and canonical.
export const metadata: Metadata = {
  // Absolute: the usual " | CauseKind" suffix would repeat the brand.
  title: { absolute: "CauseKind Campaigns: Donate to Sahas Charitable Trust" },
  description: "Donate to Sahas Charitable Trust, an 80G-registered NGO trust based in Palghar, Maharashtra. Give to its campaigns on CauseKind.",
  alternates: { canonical: "/sahas" },
};

export default async function SahasHubPage({ params }: { params: Promise<{ locale: string }> }) {
  // Without this the server-rendered cards below are always English.
  setRequestLocale((await params).locale);
  // Plain links to every live campaign for crawlers that do not run JavaScript:
  // the campaign cards are drawn in the browser, so without this the campaign
  // pages have no inbound link in the first HTML. Hidden from JS browsers.
  const live = FEATURES.sahas ? await sahasCampaigns.live().catch(() => []) : [];
  // CollectionPage JSON-LD: the hub lists Sahas campaigns. Same name and
  // description as the metadata above.
  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "CauseKind Campaigns",
    description: "Donate to Sahas Charitable Trust, an 80G-registered NGO trust based in Palghar, Maharashtra. Give to its campaigns on CauseKind.",
    url: "https://www.causekind.com/sahas",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionLd) }}
      />
      {/* Server-rendered intro, passed into the hub so it shows under the
          heading and is in the first HTML (no JS needed to see it). */}
      {live.length > 0 && (
        <noscript>
          <ul>
            {live.map((c) => <li key={c.slug}><a href={`/sahas/${c.slug}`}>{c.title}</a></li>)}
          </ul>
        </noscript>
      )}
      <SahasHubClient
        intro={
          <SahasIntroCard>
            <p className="m-0">
              <UiText>These campaigns are run by Sahas Charitable Trust. CauseKind was started by Sahas, so the campaigns are shown here under the CauseKind name. Sahas is a registered charity in Palghar, Maharashtra. It helps poor children and families with school, health and daily needs.</UiText>
            </p>
            <p className="m-0">
              <UiText>You can help in two ways: give the items on a campaign&apos;s list, or donate money safely by UPI, card, net banking or wallet. Your money goes to Sahas Charitable Trust, which has 12A and 80G approval. Every donor gets a thank-you certificate by email. For an 80G tax receipt, tick the box on the donation form and add your PAN and address.</UiText>
            </p>
          </SahasIntroCard>
        }
        // Planned text from Thin-Pages-Text-Drafts (Audit Report 6, 26 Nov 2026):
        // the hub was still thin (271 words).
        outro={
          <SahasIntroCard heading={{ id: "sahas-how-heading", text: <UiText>How CauseKind campaigns work</UiText> }}>
            <p className="m-0">
              <UiText>Each campaign shows what Sahas needs right now, how much is needed, and the last date. Active campaigns are open now. Upcoming ones will open soon. Completed ones show what was done.</UiText>
            </p>
            <p className="m-0">
              <UiText>You can give items from the list, or donate money safely by UPI, card, net banking or wallet. Every donor gets a thank-you certificate by email. Money donations can get an 80G tax receipt: tick the box and add your PAN and address on the donation form.</UiText>
            </p>
          </SahasIntroCard>
        }
      />
    </>
  );
}
