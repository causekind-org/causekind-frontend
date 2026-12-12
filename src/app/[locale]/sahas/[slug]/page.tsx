import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { ApiError, sahasCampaigns } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import SahasCampaignClient from "./SahasCampaignClient";

type Props = { params: Promise<{ slug: string; locale: string }> };

/**
 * The server part of /sahas/[slug]: the campaign itself is drawn in the browser
 * (SahasCampaignClient), but search engines read the title, description and
 * canonical from here, in the first HTML.
 *
 * <p>The canonical is built from the slug alone, so a link shared with tracking
 * parameters (?utm_source=…) counts as the same page and does not become a
 * second URL in search results. Only public campaign fields are used.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  setRequestLocale(locale);
  const canonical = `/sahas/${slug}`;
  if (!FEATURES.sahas) return { robots: { index: false, follow: false } };

  try {
    const { card: c } = await sahasCampaigns.detail(slug);
    // A paused campaign shows "not available", so it stays out of search.
    if (c.phase === "PAUSED") return { title: "CauseKind Campaign", alternates: { canonical }, robots: { index: false, follow: true } };

    const place = [c.city, c.state].filter(Boolean).join(", ");
    const how = c.collectsItems && c.collectsMoney ? "Give items or donate money on CauseKind."
      : c.collectsItems ? "Give items from its list on CauseKind."
      : c.collectsMoney ? "Donate money on CauseKind."
      : "See what is needed on CauseKind.";
    const summary = c.summary?.trim();
    const description = (summary || `${c.title}: a campaign by Sahas Charitable Trust${place ? ` in ${place}` : ""}. ${how}`)
      .replace(/\s+/g, " ")
      .slice(0, 160);
    const images = c.imageUrl ? [c.imageUrl] : ["/og-default.png"];

    return {
      title: c.title,
      description,
      alternates: { canonical },
      openGraph: { title: `${c.title} | CauseKind`, description, type: "website", images },
    };
  } catch (e) {
    // An unknown slug is a soft 404 on the page, so keep it out of search.
    // A failed lookup (backend down) is temporary: keep the canonical, no noindex.
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) {
      return { title: "Campaign not found", alternates: { canonical }, robots: { index: false, follow: true } };
    }
    return { title: "CauseKind Campaign", alternates: { canonical } };
  }
}

export default function SahasCampaignPage() {
  return <SahasCampaignClient />;
}
