/**
 * City landing pages at /requests/city/<slug>.
 *
 * Donor guides, not local directories: a city page explains how someone in that
 * city can give, and lists live verified requests. Requests whose city matches
 * one of `aliases` are shown first as local; everything else is labelled with
 * its own location, never presented as being in this city.
 *
 * Rules for the copy:
 * - Each intro is written for its city. Swapping only the name is not allowed.
 * - No pickup service: donor and receiver arrange the handover in the app.
 * - 80G applies only to money given to Sahas Charitable Trust, never to items.
 * - seoTitle must be 48 characters or fewer (" | CauseKind" is appended).
 *
 * Read by scripts/generate-static-slugs.mjs (CITY_SLUGS): keep one "  {" line
 * per entry and a `slug: "..."` field in each.
 */
export type CityPage = {
  slug: string;
  name: string;
  /** Lower-case city names a request's `city` field may use for this city. */
  aliases: string[];
  seoTitle: string;
  seoDescription: string;
  tagline: string;
  intro: string[];
  heroImage: string;
};

export const CITY_PAGES: CityPage[] = [
  {
    slug: "bangalore",
    name: "Bangalore",
    aliases: ["bangalore", "bengaluru", "bangalore urban", "bengaluru urban"],
    seoTitle: "Donate Clothes & Items in Bangalore",
    seoDescription:
      "Donate clothes, laptops, books and household items from Bangalore to verified people and NGOs. Hand over nearby or ship a new item straight to them.",
    tagline: "Give from Bengaluru to verified needs",
    intro: [
      "Bangalore has a lot of things that still work: laptops replaced after an upgrade, books from finished courses, clothes that no longer fit. On CauseKind you can give them to a verified person or NGO instead of letting them sit in a cupboard.",
      "Every request on CauseKind is checked before it goes live. Most come from students and families who cannot buy the item themselves, and laptops and study material are among the most requested items. If you are upgrading your own device, wipe your data first and list the old one.",
      "There is no collection centre and no pickup service. When a request is near you, you and the receiver agree a handover time and place in the app. When it is in another city, you can choose to buy a new item and ship it straight to the address the receiver shares after accepting your offer. CauseKind never takes payment for items.",
    ],
    heroImage: "/images/categories/electronics-v3.webp",
  },
  {
    slug: "mumbai",
    name: "Mumbai",
    aliases: ["mumbai", "mumbai suburban", "bombay", "navi mumbai", "thane", "vasai", "virar", "vasai-virar"],
    seoTitle: "Donate Clothes & Items in Mumbai",
    seoDescription:
      "Donate clothes, books and household items from Mumbai to verified people and NGOs. Agree a handover nearby or ship a new item directly to them.",
    tagline: "Give from Mumbai to verified needs",
    intro: [
      "In Mumbai, space is short, so clothes, utensils and books that are no longer used often get thrown away. CauseKind lets you give them to a verified person or NGO who has asked for exactly that item.",
      "Mumbai stretches from Colaba to Virar, so distance matters. CauseKind matches item donations within about 10 km first. If a request is further away, the app tells you how far it is and asks whether you still want to give, so you never commit to a trip by accident.",
      "There is no pickup service. You and the receiver agree the handover in the app, or, for a new item, you can order it online, prepaid, and have it shipped to the address the receiver shares after accepting. Giving money instead? Donations to Sahas Charitable Trust are 80G-eligible; item donations are not.",
    ],
    heroImage: "/images/categories/clothing-v3.webp",
  },
  {
    slug: "pune",
    name: "Pune",
    aliases: ["pune", "pimpri-chinchwad", "pimpri chinchwad", "pimpri", "chinchwad"],
    seoTitle: "Donate Clothes & Items in Pune",
    seoDescription:
      "Donate clothes, books, laptops and household items from Pune to verified students, families and NGOs. Hand over nearby or ship a new item to them.",
    tagline: "Give from Pune to verified needs",
    intro: [
      "Pune is a city of students, and every academic year leaves behind textbooks, stationery, laptops and clothes that someone else could use. CauseKind connects you with a verified person or NGO who has asked for that item.",
      "Education requests are among the most common on CauseKind: a laptop for a computer science student, books for the new syllabus, a school bag before term starts. Each request says what is needed, how many, and why, and is checked before it goes live.",
      "There is no pickup service. For a request near you, you and the receiver agree a handover place and time in the app. For one further away, you can buy the item new and ship it to the address the receiver shares once your offer is accepted.",
    ],
    heroImage: "/images/categories/education-v3.webp",
  },
];

export function cityBySlug(slug: string): CityPage | undefined {
  return CITY_PAGES.find((c) => c.slug === slug);
}

/** True when a request's free-text city belongs to this city page. */
export function isInCity(city: CityPage, requestCity: string | null | undefined): boolean {
  const value = (requestCity ?? "").toLowerCase();
  return city.aliases.some((alias) => new RegExp(`(^|[^a-z])${alias.replace(/[-]/g, "\\-")}([^a-z]|$)`).test(value));
}
