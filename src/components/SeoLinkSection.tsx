import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  ArrowRight, BookOpen, Briefcase, Dumbbell, GraduationCap, HeartPulse, Home, LifeBuoy, MapPin, Monitor, Shirt, Sofa, Tag,
  type LucideIcon,
} from "lucide-react";
import { IN_KIND_CATEGORIES } from "@/lib/inKindCategories";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "medical-aid": HeartPulse, education: GraduationCap, livelihood: Briefcase, relief: LifeBuoy, household: Home,
  furniture: Sofa, clothing: Shirt, electronics: Monitor, sports: Dumbbell,
};

const CATEGORY_PREFIX = "/requests/category/";
const CITY_PREFIX = "/requests/city/";

/** Card layout: categories as icon tiles, cities as pin tiles, everything else as guide rows. */
function CardLinks({ links, withSubheads }: { links: LinkItem[]; withSubheads: boolean }) {
  const cats = links.filter((l) => l.href.startsWith(CATEGORY_PREFIX));
  const cities = links.filter((l) => l.href.startsWith(CITY_PREFIX));
  const guides = links.filter((l) => !l.href.startsWith(CATEGORY_PREFIX) && !l.href.startsWith(CITY_PREFIX));
  const sub = (t: string) => withSubheads && <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-stone-500 dark:text-stone-400">{t}</h3>;
  const tile = "group flex items-center gap-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-white/80 dark:bg-white/5 p-3 transition-colors hover:border-[#b04a15] dark:hover:border-[#e07b3a]";
  const iconBox = "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#b04a15]/10 text-[#b04a15] dark:bg-[#e07b3a]/15 dark:text-[#e07b3a]";
  return (
    <div className="mt-6 space-y-6">
      {cats.length > 0 && <div>
        {sub("Categories")}
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {cats.map((l) => {
            const Icon = CATEGORY_ICONS[l.href.slice(CATEGORY_PREFIX.length)] ?? Tag;
            return (
              <li key={l.href}>
                <Link href={l.href} className={tile}>
                  <span className={iconBox}><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span className="text-sm font-semibold text-stone-800 dark:text-stone-100 group-hover:text-[#b04a15] dark:group-hover:text-[#e07b3a]">{l.name}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>}
      {cities.length > 0 && <div>
        {sub("Cities")}
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {cities.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className={`${tile} sm:flex-col sm:items-start sm:p-4`}>
                <span className={iconBox}><MapPin className="h-5 w-5" aria-hidden="true" /></span>
                <span>
                  <span className="block text-base font-bold text-stone-900 dark:text-stone-100 group-hover:text-[#b04a15] dark:group-hover:text-[#e07b3a]">{l.name}</span>
                  <span className="block text-xs text-stone-500 dark:text-stone-400">How to give locally</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>}
      {guides.length > 0 && <div>
        {sub("Guides")}
        <ul className="divide-y divide-stone-200 dark:divide-white/10 overflow-hidden rounded-2xl border border-stone-200 dark:border-white/10 bg-white/80 dark:bg-white/5">
          {guides.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[#b04a15]/5">
                <BookOpen className="h-5 w-5 shrink-0 text-stone-400 group-hover:text-[#b04a15] dark:group-hover:text-[#e07b3a]" aria-hidden="true" />
                <span className="flex-1 text-sm font-semibold text-stone-800 dark:text-stone-100">{l.name}</span>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#b04a15] dark:text-[#e07b3a] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </div>}
    </div>
  );
}

type LinkItem = { name: string; href: string };

/** URL slug → key under categoryStrip.categories (medical-aid → medicalAid). */
function categoryKey(slug: string) {
  return slug.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

/**
 * A slim, server-rendered "intro + links" block placed at the bottom of a page
 * (above the footer), so it is in the first HTML without touching the hero.
 * Pass `links`, or `withCategories` to list the nine category pages first.
 */
export async function SeoLinkSection({
  id,
  heading,
  intro,
  links = [],
  withCategories = false,
  card = false,
}: {
  id: string;
  heading: string;
  intro: string;
  links?: LinkItem[];
  withCategories?: boolean;
  /**
   * Category pages: heading above a white card, matching the "Donation
   * Guidelines" card (ck-cat-guidelines-bento, loaded by CategoryPageClient)
   * at the same max-w-5xl width.
   */
  card?: boolean;
}) {
  const tc = withCategories ? await getTranslations("categoryStrip.categories") : null;
  const all: LinkItem[] = [
    ...(tc ? IN_KIND_CATEGORIES.map((c) => ({ name: tc(categoryKey(c.slug)), href: `/requests/category/${c.slug}` })) : []),
    ...links,
  ];
  if (card) {
    return (
      <section aria-labelledby={id} className="mx-auto w-full max-w-5xl px-4 sm:px-6 pb-16">
        <h2 id={id} className="mb-6 text-xl font-bold text-stone-900 dark:text-stone-100">
          {heading}
        </h2>
        <div className="ck-cat-guidelines-bento rounded-[2rem] overflow-hidden border border-stone-200/50 dark:border-white/10 bg-white/40 dark:bg-black/20 backdrop-blur-xl shadow-lg p-6 sm:p-8">
          <p className="text-base leading-[1.6] text-stone-700 dark:text-stone-300 break-words">{intro}</p>
          {all.length > 0 && <CardLinks links={all} withSubheads={new Set(all.map((l) => l.href.startsWith(CATEGORY_PREFIX) ? 0 : l.href.startsWith(CITY_PREFIX) ? 1 : 2)).size > 1} />}
        </div>
      </section>
    );
  }
  return (
    <section aria-labelledby={id} className="mx-auto w-full max-w-7xl px-4 sm:px-6 py-10">
      <h2 id={id} className="text-xl sm:text-2xl font-extrabold tracking-tight text-stone-900 dark:text-stone-100">
        {heading}
      </h2>
      <p className="mt-2 max-w-2xl text-sm sm:text-base text-stone-600 dark:text-stone-400">{intro}</p>
      {all.length > 0 && <ul className="mt-4 flex flex-wrap gap-2">
        {all.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="inline-flex min-h-10 items-center rounded-full border border-stone-300 dark:border-stone-700 px-4 text-sm font-semibold text-stone-700 dark:text-stone-200 hover:border-[#b04a15] hover:text-[#b04a15] dark:hover:text-[#e07b3a] transition-colors"
            >
              {l.name}
            </Link>
          </li>
        ))}
      </ul>}
    </section>
  );
}
