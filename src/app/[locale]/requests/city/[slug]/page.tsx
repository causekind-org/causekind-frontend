import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, MapPin, PackageCheck, Handshake, Truck } from "lucide-react";
import Link from "@/components/AppLink";
import { getPublicItemRequests, type PublicItemRequest } from "@/lib/api";
import { CITY_PAGES, cityBySlug, isInCity } from "@/lib/cityPages";
import { LiveNeedCard } from "@/components/home/LiveNeedCard";
import { SeoLinkSection } from "@/components/SeoLinkSection";
import "../../category/[slug]/CategoryPageClient.css";

// Same cache as /requests: the request list is live, the copy is editorial.
export const revalidate = 60;

/** How many requests the page lists before sending people to /requests. */
const SHOWN = 6;

type Params = { params: Promise<{ slug: string; locale: string }> };

export function generateStaticParams() {
  return CITY_PAGES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, locale } = await params;
  setRequestLocale(locale);
  const city = cityBySlug(slug);
  if (!city) return { title: "City not found" };
  return {
    title: city.seoTitle,
    description: city.seoDescription,
    alternates: { canonical: `/requests/city/${city.slug}` },
    openGraph: { title: `${city.seoTitle} | CauseKind`, description: city.seoDescription, type: "article", images: ["/og-default.png"] },
  };
}

const GUIDE_LINKS = [
  { name: "Where to donate clothes near you", href: "/blog/where-to-donate-clothes-near-me-india" },
  { name: "How local donation matching works", href: "/blog/how-local-donation-matching-works-india" },
  { name: "How to donate laptops and electronics", href: "/blog/how-to-donate-laptops-electronics-india" },
  { name: "How to donate books in India", href: "/blog/how-to-donate-books-india" },
  { name: "How to donate old shoes", href: "/blog/how-to-donate-old-shoes-india" },
  { name: "How to get proof your donation was delivered", href: "/blog/proof-of-donation-delivery-india" },
  { name: "Guide to in-kind donations", href: "/blog/ultimate-guide-in-kind-donations-india" },
];

export default async function CityPage({ params }: Params) {
  const { slug, locale } = await params;
  setRequestLocale(locale);
  const city = cityBySlug(slug);
  if (!city) notFound();

  const all: PublicItemRequest[] = await getPublicItemRequests().catch(() => []);
  const local = all.filter((r) => isInCity(city, r.city));
  // Only this city's own requests: a Bangalore page never lists Mumbai needs.
  const shown = local.slice(0, SHOWN);
  const hasLocal = local.length > 0;

  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${city.seoTitle} | CauseKind`,
    description: city.seoDescription,
    url: `https://www.causekind.com/requests/city/${city.slug}`,
  };

  const ways = [
    {
      Icon: Handshake,
      title: `Hand over in ${city.name}`,
      desc: "For a request within about 10 km, you and the receiver agree a time and a safe public place in the app.",
    },
    {
      Icon: Truck,
      title: "Ship a new item",
      desc: "Choose “I will purchase a new item”. Once your offer is accepted, order it online, prepaid, to the address the receiver shares.",
    },
    {
      Icon: PackageCheck,
      title: "List what you have",
      desc: "List an item you own with a photo. When a verified request near you matches it, you will hear about it.",
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionLd).replace(/</g, "\\u003c") }}
      />
      <div className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-10">
        <Link
          href="/requests"
          className="inline-flex items-center gap-1.5 relative before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] text-sm font-semibold text-stone-500 transition-colors hover:text-[var(--ck-role-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ck-role-accent)] rounded dark:text-stone-400"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          All needs
        </Link>

        {/* Hero: the category pages' hero, with the intro shown rather than on hover. */}
        <header className="ck-cat-hero mt-5" style={{ cursor: "default" }}>
          <div className="ck-cat-hero__bg">
            <Image src={city.heroImage} alt="" fill priority fetchPriority="high" unoptimized sizes="100vw" className="object-cover" style={{ objectPosition: "center 35%" }} />
          </div>
          <div
            className="ck-cat-hero__overlay"
            style={{ background: "linear-gradient(to top, rgba(176,74,21,0.85) 0%, rgba(176,74,21,0.3) 45%, rgba(0,0,0,0.12) 100%)", opacity: 0.8 }}
          />
          <div className="ck-cat-hero__orbs" aria-hidden="true">
            <div className="ck-cat-orb ck-cat-orb--1" />
            <div className="ck-cat-orb ck-cat-orb--2" />
            <div className="ck-cat-orb ck-cat-orb--3" />
          </div>
          <div className="relative z-10 flex flex-col gap-2.5 max-w-2xl">
            <span className="ck-cat-hero__icon-wrap">
              <span className="ck-cat-hero__icon-inner">
                <MapPin className="w-7 h-7 text-white" aria-hidden="true" />
              </span>
            </span>
            <h1 className="text-[clamp(2rem,1.5rem+1.8vw,2.85rem)] font-bold leading-tight text-white drop-shadow-md">
              {city.seoTitle}
            </h1>
            <div>
              <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs sm:text-sm font-semibold text-white/95 backdrop-blur-md bg-white/20 border border-white/25 shadow-sm">
                {city.tagline}
              </span>
            </div>
          </div>
        </header>

        {/* City intro: the page's own text, in the same card as "Donation Guidelines". */}
        <section className="mt-10" aria-labelledby="city-intro">
          <h2 id="city-intro" className="mb-6 text-xl font-bold text-stone-900 dark:text-stone-100">
            Giving from {city.name}
          </h2>
          <div className="ck-cat-guidelines-bento rounded-[2rem] overflow-hidden border border-stone-200/50 dark:border-white/10 bg-white/40 dark:bg-black/20 backdrop-blur-xl shadow-lg p-6 sm:p-8 space-y-4">
            {city.intro.map((p) => (
              <p key={p.slice(0, 32)} className="text-base leading-[1.6] text-stone-700 dark:text-stone-300 break-words">{p}</p>
            ))}
            <p className="text-base leading-[1.6] text-stone-700 dark:text-stone-300 break-words">
              Donate clothes online on CauseKind in {city.name}, then hand them over in person: no courier, and no pickup to wait for.
            </p>
          </div>
        </section>

        {city.faqs?.map((f) => (
          <section key={f.question} className="mt-8">
            <h2 className="mb-3 text-xl font-bold text-stone-900 dark:text-stone-100">{f.question}</h2>
            <p className="text-base leading-[1.6] text-stone-700 dark:text-stone-300 break-words">{f.answer}</p>
          </section>
        ))}

        <div className="ck-cat-divider" aria-hidden="true" />

        {/* Live requests, server-rendered. Never labelled as local unless they are. */}
        <section className="mt-10" aria-labelledby="city-requests">
          <h2 id="city-requests" className="text-xl font-bold text-stone-900 dark:text-stone-100">
            Verified requests in {city.name}
          </h2>
          <p className="mt-1 mb-6 text-sm text-stone-500 dark:text-stone-400">
            Each card shows where the receiver is.
          </p>
          {!hasLocal ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-stone-300 dark:border-zinc-700 bg-white/60 dark:bg-zinc-900/50 px-6 py-10 text-center">
              <MapPin className="w-6 h-6 text-[var(--ck-role-accent)]" aria-hidden="true" />
              <p className="text-sm sm:text-base font-bold text-stone-700 dark:text-stone-200">No open requests in {city.name} yet</p>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 max-w-md">You can still help a verified request anywhere in India: buy a new item and ship it to them. Or list an item now and be matched when a need near you comes in.</p>
              <Link
                href="/requests"
                className="mt-2 inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[var(--ck-role-accent)] text-white text-sm font-bold hover:opacity-90 transition-opacity"
              >
                Browse all needs
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
              {shown.map((r) => (
                <LiveNeedCard
                  key={r.id}
                  need={{
                    category: r.category,
                    title: r.title,
                    description: r.description,
                    city: r.city,
                    quantity: r.quantity,
                    urgent: r.urgency === "CRITICAL" || r.emergency,
                    byName: r.requesterType === "NGO" ? r.organizationName : r.doneeFirstName,
                  }}
                  href={`/requests/${r.id}/offer`}
                  ctaLabel="Offer this item"
                  viewHref={`/requests/${r.id}`}
                />
              ))}
            </div>
          )}
          {local.length > shown.length && (
            <Link
              href="/requests"
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 dark:text-stone-300 hover:text-[var(--ck-role-accent)]"
            >
              See all open requests
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          )}
        </section>

        {/* Ways to give: same step cards as "How donating works". */}
        <section className="mt-16" aria-labelledby="city-ways">
          <div className="mb-10 text-center">
            <h2 id="city-ways" className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100">
              Three ways to give from {city.name}
            </h2>
            <p className="text-stone-500 dark:text-stone-400 mt-2 text-base sm:text-lg">
              No pickup service and no middlemen. CauseKind never takes payment for items.
            </p>
          </div>
          <div className="grid lg:grid-cols-3 gap-6">
            {ways.map(({ Icon, title, desc }) => (
              <div key={title} className="flex flex-col items-center text-center p-8 bg-white/60 dark:bg-black/20 backdrop-blur-md rounded-3xl border border-stone-200/80 dark:border-white/10 shadow-lg">
                <div className="w-14 h-14 flex items-center justify-center rounded-2xl bg-[var(--ck-role-accent)] text-white mb-5 shadow-lg shadow-[var(--ck-role-accent)]/30">
                  <Icon className="w-7 h-7" aria-hidden="true" />
                </div>
                <h3 className="text-xl font-bold text-stone-800 dark:text-stone-100 mb-3">{title}</h3>
                <p className="text-sm sm:text-base text-stone-500 dark:text-stone-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-col sm:flex-row justify-center gap-4">
            <Link
              href="/requests"
              className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[var(--ck-role-accent)] text-white font-bold hover:opacity-90 transition-opacity shadow-lg"
            >
              Browse all needs
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/items/new"
              className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-100 font-bold hover:border-[var(--ck-role-accent)] transition-colors"
            >
              List an item
            </Link>
          </div>
        </section>
      </div>

      <SeoLinkSection
        id={`${city.slug}-guides`}
        heading="Categories and guides"
        intro={`What to give from ${city.name}, and how to prepare it. Each category has its own guidance on what genuinely helps.`}
        links={GUIDE_LINKS}
        withCategories
        card
      />
    </>
  );
}
