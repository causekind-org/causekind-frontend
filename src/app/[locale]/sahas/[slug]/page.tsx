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
    if (c.phase === "PAUSED") return { title: { absolute: "CauseKind Campaign" }, alternates: { canonical }, robots: { index: false, follow: true } };

    const place = [c.city, c.state].filter(Boolean).join(", ");
    const how = c.collectsItems && c.collectsMoney ? "Give items or donate money on CauseKind."
      : c.collectsItems ? "Give items from its list on CauseKind."
      : c.collectsMoney ? "Donate money on CauseKind."
      : "See what is needed on CauseKind.";
    const summary = c.summary?.trim();
    const fallback = `${c.title}: a campaign by Sahas Charitable Trust${place ? ` in ${place}` : ""}. ${how}`;
    // A short admin summary ("Feed a Stray Animal") makes a weak search snippet,
    // so it is followed by who runs the campaign and how to help.
    const description = (summary && summary.length >= 110 ? summary : summary ? `${summary.replace(/[.\s]+$/, "")}. A campaign by Sahas Charitable Trust${place ? ` in ${place}` : ""}, 80G registered. ${how}` : fallback)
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
    return { title: { absolute: "CauseKind Campaign" }, alternates: { canonical } };
  }
}

/**
 * The campaign is drawn in the browser, so a crawler that does not run
 * JavaScript sees an empty page: no heading, no text, no links. This is the
 * same content as a plain `<noscript>` fallback. Browsers with JavaScript
 * never show it, so nothing changes on screen.
 */
async function NoJsFallback({ params }: Props) {
  const { slug } = await params;
  if (!FEATURES.sahas) return null;
  try {
    const { card: c, description, items } = await sahasCampaigns.detail(slug);
    if (c.phase === "PAUSED") return null;
    const place = [c.city, c.state].filter(Boolean).join(", ");
    const about = (description || c.summary || "").replace(/\s+/g, " ").trim().slice(0, 700);
    return (
      <noscript>
        <nav><a href="/sahas">CauseKind Campaigns</a> &rsaquo; {c.title}</nav>
        <h1>{c.title}</h1>
        <p>A campaign by Sahas Charitable Trust{place ? ` in ${place}` : ""}. Sahas is an 80G-registered trust; CauseKind hosts the campaign.</p>
        {about && <p>{about}</p>}
        {items.length > 0 && (
          <ul>{items.map((i) => <li key={i.driveId}>{i.itemName}: {i.quantityNeeded} needed</li>)}</ul>
        )}
        <p><a href="/sahas">See all CauseKind campaigns</a> · <a href="/faq">Donation FAQ</a> · <a href="/blog/sahas-charitable-trust-campaigns">How the campaigns and 80G work</a></p>
      </noscript>
    );
  } catch {
    // Backend down or unknown slug: the page itself shows the right message.
    return null;
  }
}

export default function SahasCampaignPage({ params }: Partial<Props>) {
  return (
    <>
      {params && <NoJsFallback params={params} />}
      <SahasCampaignClient />
    </>
  );
}
