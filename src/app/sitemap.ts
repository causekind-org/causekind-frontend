import { MetadataRoute } from 'next';
import { blogPosts } from '@/data/blogData';
import { IN_KIND_CATEGORIES } from '@/lib/inKindCategories';
import { CITY_PAGES } from '@/lib/cityPages';
import { initiatives } from '@/lib/initiatives';
import { FEATURES } from '@/lib/features';

// Fixed, not new Date(): a lastmod that changes on every request tells crawlers
// nothing. Bump it when the static pages' content actually changes.
const STATIC_LASTMOD = new Date('2026-11-16T00:00:00+05:30');

/**
 * Every URL here must be canonical and final — the same www host the canonical
 * tags use, and never one that redirects. Two rules follow from that:
 *
 * <p>1. Nothing that 3xx's belongs in this list. `/help` permanently redirects
 * to `/faq`, so `/faq` is listed and `/help` is not.
 *
 * <p>2. Auth-gated and utility routes (`/login`, `/register`, `/dashboard`,
 * `/profile`, `/thank-you`, the "new listing/request" wizards) are omitted. They render
 * nothing indexable for a signed-out crawler, and listing them burns crawl
 * budget that should go to the articles.
 *
 * <p>Blog posts are derived from blogData rather than listed by hand, so a new
 * article appears here automatically the moment it is added.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://www.causekind.com';

  // Root is '', not '/'. Next normalises the homepage's canonical tag to
  // https://www.causekind.com with no trailing slash, and the sitemap has to
  // name the identical string or the two disagree about the same page.
  const routes = [
    '',
    '/about',
    '/blog',
    // Money campaigns and the old /donate page only show "Coming soon" while
    // FEATURES.money is off; they rejoin the sitemap when it is turned on.
    ...(FEATURES.money ? ['/campaigns', '/donate'] : []),
    '/privacy',
    '/terms',
    '/refund',
    '/faq',
    '/contact',
    '/requests',
    '/ngo',
    '/donate/money',
    '/fundraisers',
    '/sahas',
    ...initiatives.map((i) => `/initiatives/${i.slug}`),
  ];

  const sitemapEntries: MetadataRoute.Sitemap = routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: STATIC_LASTMOD,
    changeFrequency: route === '' ? 'daily' : 'weekly',
    priority: route === '' ? 1.0 : 0.8,
  }));

  // The nine category pages.
  //
  // They were missing while every other indexable route was listed, which was
  // the odd one out rather than a deliberate exclusion: each is statically
  // generated, carries its own generateMetadata and declares
  // `/requests/category/<slug>` as its canonical. A canonical page absent from
  // the sitemap is a page asking to be indexed and never being offered.
  //
  // Derived from IN_KIND_CATEGORIES — the same registry generateStaticParams
  // uses — so adding a category cannot leave its page unlisted, and the URL here
  // cannot drift from the canonical the page emits.
  IN_KIND_CATEGORIES.forEach((category) => {
    sitemapEntries.push({
      url: `${baseUrl}/requests/category/${category.slug}`,
      lastModified: STATIC_LASTMOD,
      // Editorial copy, not the request list beneath it — the page's own content
      // changes rarely even though what it links to changes constantly.
      changeFrequency: 'monthly',
      priority: 0.7,
    });
  });

  // City donor guides (/requests/city/<slug>), from the same registry the
  // page and the proxy allow-list use.
  CITY_PAGES.forEach((city) => {
    sitemapEntries.push({
      url: `${baseUrl}/requests/city/${city.slug}`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.7,
    });
  });

  // Add dynamic blog posts
  // A post with canonicalSlug points at another post, so it is not listed.
  blogPosts.filter((post) => !post.canonicalSlug).forEach((post) => {
    sitemapEntries.push({
      url: `${baseUrl}/blog/${post.slug}`,
      lastModified: new Date(post.dateModified ?? post.datePublished),
      changeFrequency: 'monthly',
      priority: 0.6,
    });
  });

  // Verified NGOs' public pages. Only approved NGOs have a slug the API lists; if
  // the API is unreachable at build time the sitemap still renders, without them.
  for (const slug of await publicNgoSlugs()) {
    sitemapEntries.push({
      url: `${baseUrl}/ngos/${slug}`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.6,
    });
  }

  // Public request pages: NGO requests only. A person's request is noindex
  // (F-24) and must never be listed, so anything not explicitly "NGO" is skipped.
  for (const id of await publicNgoRequestIds()) {
    sitemapEntries.push({
      url: `${baseUrl}/requests/${id}`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.5,
    });
  }

  // Live public fundraisers.
  for (const id of await publicFundraiserIds()) {
    sitemapEntries.push({
      url: `${baseUrl}/fundraisers/${id}`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.5,
    });
  }

  // Live campaign pages (/sahas/<slug>). Paused ones show "not available" and
  // are noindex, so they are left out.
  if (FEATURES.sahas) {
    for (const slug of await publicCampaignSlugs()) {
      sitemapEntries.push({
        url: `${baseUrl}/sahas/${slug}`,
        lastModified: STATIC_LASTMOD,
        changeFrequency: 'weekly',
        priority: 0.6,
      });
    }
  }

  // Open NGO drives (/drives/<id>).
  for (const id of await publicDriveIds()) {
    sitemapEntries.push({
      url: `${baseUrl}/drives/${id}`,
      lastModified: STATIC_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.5,
    });
  }

  return sitemapEntries;
}

async function publicCampaignSlugs(): Promise<string[]> {
  try {
    const res = await fetch(`${SITEMAP_API}/api/v1/sahas/campaigns`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const body = (await res.json()) as unknown;
    if (!Array.isArray(body)) return [];
    return body
      .filter((c): c is { slug: string; phase?: string } => !!c && typeof c === 'object' && typeof (c as { slug?: unknown }).slug === 'string')
      .filter((c) => c.phase !== 'PAUSED' && /^[a-z0-9-]+$/.test(c.slug))
      .map((c) => c.slug);
  } catch {
    return [];
  }
}

async function publicDriveIds(): Promise<number[]> {
  try {
    const res = await fetch(`${SITEMAP_API}/api/v1/drives`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const body = (await res.json()) as unknown;
    if (!Array.isArray(body)) return [];
    return body
      .map((d) => (d && typeof d === 'object' ? (d as { id?: unknown }).id : undefined))
      .filter((id): id is number => Number.isInteger(id));
  } catch {
    return [];
  }
}

const SITEMAP_API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';

async function publicNgoRequestIds(): Promise<number[]> {
  try {
    const res = await fetch(`${SITEMAP_API}/api/v1/item-requests/public`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const body = (await res.json()) as unknown;
    if (!Array.isArray(body)) return [];
    return body
      .filter((r): r is { id: number; requesterType: string } => !!r && typeof r === 'object' && (r as { requesterType?: unknown }).requesterType === 'NGO' && Number.isInteger((r as { id?: unknown }).id))
      .map((r) => r.id);
  } catch {
    return [];
  }
}

async function publicFundraiserIds(): Promise<number[]> {
  try {
    const res = await fetch(`${SITEMAP_API}/api/v1/fundraising/public/campaigns`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const body = (await res.json()) as unknown;
    if (!Array.isArray(body)) return [];
    return body
      .map((c) => (c && typeof c === 'object' ? (c as { id?: unknown }).id : undefined))
      .filter((id): id is number => Number.isInteger(id));
  } catch {
    return [];
  }
}

async function publicNgoSlugs(): Promise<string[]> {
  try {
    const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';
    const res = await fetch(`${api}/api/v1/ngos`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const body = (await res.json()) as { slugs?: unknown };
    return Array.isArray(body.slugs) ? body.slugs.filter((s): s is string => typeof s === 'string' && /^[a-z0-9-]+$/.test(s)) : [];
  } catch {
    return [];
  }
}

