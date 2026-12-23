import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import Link from "@/components/AppLink";
import { PageSkeleton } from "@/components/skeletons";
import { UiText } from "@/components/UiText";
import { ApiError, sahasCampaigns, type SahasCampaignDetail } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import SahasCampaignClient from "./SahasCampaignClient";

type Props = { params: Promise<{ slug: string; locale: string }> };

/** At most 160 characters, cut after a whole word so a search snippet never ends mid-word. */
const snippet = (text: string) => {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= 160) return t;
  const cut = t.slice(0, 160);
  const space = t[160] === " " ? 160 : cut.lastIndexOf(" ");
  return (space > 100 ? cut.slice(0, space) : cut).replace(/[\s,;:]+$/, "");
};

/**
 * The server part of /sahas/[slug]: the full campaign page is drawn in the
 * browser (SahasCampaignClient), but search engines read the title, description,
 * canonical and the campaign's text (CampaignFirstView) from here, in the first HTML.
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
    const title = c.title.replace(/\s+/g, " ").trim();
    const description = snippet(summary && summary.length >= 110 ? summary : summary ? `${summary.replace(/[.\s]+$/, "")}. A campaign by Sahas Charitable Trust${place ? ` in ${place}` : ""}, 80G registered. ${how}` : fallback);
    const images = c.imageUrl ? [c.imageUrl] : ["/og-default.png"];

    return {
      title,
      description,
      alternates: { canonical },
      openGraph: { title: `${title} | CauseKind`, description, type: "website", images },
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
 * The campaign's title, story, items and questions as real text in the first
 * HTML. It shows while the full page loads in the browser, so search engines
 * and slow phones get the content instead of an empty skeleton.
 */
async function CampaignFirstView({ params }: Props) {
  const { slug, locale } = await params;
  setRequestLocale(locale);
  const skeleton = <PageSkeleton><div className="h-96" /></PageSkeleton>;
  if (!FEATURES.sahas) return skeleton;
  let data: SahasCampaignDetail;
  try {
    data = await sahasCampaigns.detail(slug);
  } catch {
    // Backend down or unknown slug: the page itself shows the right message.
    return skeleton;
  }
  if (data.card.phase === "PAUSED") return skeleton;

  const { card: c, items } = data;
  const place = [c.city, c.state].filter(Boolean).join(", ");
  const about = (data.description || c.summary || "").trim();
  const faqs = (data.page?.faqs ?? []).filter((f) => f.question && f.answer);
  const heading = "m-0 text-2xl font-bold";
  return (
    <div className="min-h-screen bg-[#FBF7F2] text-[#1F140D] dark:bg-zinc-950 dark:text-stone-100">
      <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-8 text-base leading-relaxed sm:px-6 sm:py-12">
        <nav className="text-sm"><Link href="/sahas" className="underline"><UiText>CauseKind Campaigns</UiText></Link> › {c.title}</nav>
        <h1 className="m-0 text-3xl font-bold leading-tight sm:text-[44px]">{c.title}</h1>
        <p className="m-0"><UiText>Organised by</UiText> <b>Sahas Charitable Trust</b>{place ? ` · ${place}` : ""}</p>
        {about && <>
          <h2 className={heading}><UiText>The need</UiText></h2>
          <p className="m-0 whitespace-pre-line ck-user-text">{about}</p>
        </>}
        {items.length > 0 && <>
          <h2 className={heading}><UiText>Items needed</UiText></h2>
          <ul className="m-0 list-disc ps-6">{items.map((i) => <li key={i.driveId}>{i.itemName}: {i.quantityNeeded}</li>)}</ul>
        </>}
        {faqs.length > 0 && <>
          <h2 className={heading}><UiText>FAQs</UiText></h2>
          {faqs.map((f) => <div key={f.question}><h3 className="m-0 text-lg font-semibold">{f.question}</h3><p className="m-0">{f.answer}</p></div>)}
        </>}
        <Link href="/sahas" className="font-semibold text-[#b04a15] underline dark:text-orange-400"><UiText>See all CauseKind campaigns</UiText></Link>
      </div>
    </div>
  );
}

export default function SahasCampaignPage({ params }: Partial<Props>) {
  return <SahasCampaignClient firstView={params && <CampaignFirstView params={params} />} />;
}
