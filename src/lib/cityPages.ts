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
 * - No pickup service: donor and receiver arrange the handover on CauseKind.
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
  /** Search questions answered on the page, as H2 + short answer. */
  faqs?: { question: string; answer: string }[];
  heroImage: string;
};

export const CITY_PAGES: CityPage[] = [
  {
    slug: "bangalore",
    name: "Bangalore",
    aliases: ["bangalore", "bengaluru", "bangalore urban", "bengaluru urban"],
    seoTitle: "Donate Clothes Online in Bangalore, Near You",
    seoDescription:
      "Where to donate old clothes, books and laptops in Bangalore: offer or list them online for free, then hand them over in person to a verified person or NGO.",
    tagline: "Give from Bengaluru to verified needs",
    intro: [
      "Bangalore has a lot of things that still work: laptops replaced after an upgrade, books from finished courses, clothes that no longer fit. On CauseKind you can give them to a verified person or NGO instead of letting them sit in a cupboard.",
      "Every request on CauseKind is checked before it goes live. Most come from students and families who cannot buy the item themselves, and laptops and study material are among the most requested items. If you are upgrading your own device, wipe your data first and list the old one.",
      "There is no collection centre and no pickup service. When a request is near you, you and the receiver agree a handover time and place on CauseKind. When it is in another city, you can choose to buy a new item and ship it straight to the address the receiver shares after accepting your offer. CauseKind never takes payment for items.",
    ],
    faqs: [
      { question: "Where Can I Donate Old Clothes in Bangalore?", answer: "List them on CauseKind with two photos and the sizes, and we look for a verified person or NGO within about 10 km who needs them. If a clothing request is open on this page, you can offer your clothes to it directly." },
      { question: "Is There Free Old Clothes Pickup in Bangalore?", answer: "CauseKind does not run a pickup service in Bangalore, and it does not charge you anything. You can agree that the receiver collects the bag from your gate, or meet at a place that suits you both, such as a metro station." },
      { question: "Where Can I Donate an Old Laptop in Bangalore?", answer: "Offer it to a student or NGO who has asked for a laptop on CauseKind. It should switch on, connect to Wi-Fi and come with its charger. Erase your data before you hand it over." },
    ],
    heroImage: "/images/categories/electronics-v3.webp",
  },
  {
    slug: "mumbai",
    name: "Mumbai",
    // Mumbai Metropolitan Region towns too, so a request from Dombivli or Kalyan shows as local (UI audit).
    aliases: [
      "mumbai", "mumbai suburban", "bombay", "navi mumbai", "thane", "vasai", "virar", "vasai-virar",
      "dombivli", "dombivali", "kalyan", "kalyan-dombivli", "mira road", "mira-bhayandar", "bhayandar",
      "bhiwandi", "ulhasnagar", "ambernath", "badlapur", "panvel", "nalasopara",
    ],
    seoTitle: "Donate Clothes Online in Mumbai, Near You",
    seoDescription:
      "Where to donate old clothes in Mumbai, Thane and Navi Mumbai: offer or list them online for free, then hand them over in person to a verified person or NGO.",
    tagline: "Give from Mumbai to verified needs",
    intro: [
      "To donate clothes in Mumbai, choose a verified request near you, offer clean clothes that match it, and agree a handover with the receiver. It is free, and requests from Thane, Navi Mumbai, Kalyan and Vasai-Virar also show on this page.",
      "In Mumbai, space is short, so clothes, utensils and books that are no longer used often get thrown away. CauseKind lets you give them to a verified person or NGO who has asked for exactly that item.",
      "Mumbai stretches from Colaba to Virar, so distance matters. CauseKind matches item donations within about 10 km first. If a request is further away, CauseKind tells you how far it is and asks whether you still want to give, so you never commit to a trip by accident.",
      "There is no pickup service. You and the receiver agree the handover on CauseKind, or, for a new item, you can order it online, prepaid, and have it shipped to the address the receiver shares after accepting. Giving money instead? Donations to Sahas Charitable Trust are 80G-eligible; item donations are not.",
    ],
    faqs: [
      { question: "Where Can I Donate Old Clothes in Mumbai?", answer: "Offer them to a verified person or NGO who has asked for clothes on CauseKind. If nothing here matches, list your clothes with two photos and the sizes, and we look for someone who needs them within about 10 km." },
      { question: "Is There Clothes Donation Pickup in Mumbai?", answer: "CauseKind does not run a pickup service in Mumbai. You can agree that the receiver collects the bag from you, or meet at a place that suits you both, such as a railway station on your line." },
      { question: "What Should I Donate Before the Mumbai Monsoon?", answer: "Raincoats, umbrellas, rubber footwear, water-resistant school bags and quick-drying clothes help most when given in May or early June. Dry everything fully before you pack it, because damp clothes grow mould quickly in the rains." },
    ],
    heroImage: "/images/categories/clothing-v3.webp",
  },
  {
    // CauseKind's own office city. These towns also stay in Mumbai's aliases, so a
    // request from Virar shows on both pages.
    slug: "vasai-virar",
    name: "Vasai-Virar",
    aliases: ["vasai-virar", "vasai virar", "vasai", "virar", "nalasopara", "nallasopara", "naigaon"],
    seoTitle: "Donate Clothes Online in Vasai-Virar",
    seoDescription:
      "Donate clothes online in Vasai, Virar and Nalasopara to verified people and NGOs near you. Free to use, no pickup service: hand over in person.",
    tagline: "Give from Vasai-Virar to verified needs",
    intro: [
      "Vasai-Virar is home for CauseKind: our office is here. From Naigaon and Vasai Road to Nalasopara and Virar, many families live only a few stations apart, so something you no longer use may be needed very close to you.",
      "People here can ask for everyday things such as clothes, school books, utensils, furniture or a working phone. Our team checks every request before it is shown. Read what is asked, check the size and condition of what you have, and offer only what matches.",
      "There is no pickup service. Once the receiver accepts, the two of you agree a time and a busy public place on CauseKind, for example near a railway station. Offers further away, in Mumbai or Palghar, are possible too: CauseKind shows the distance first, so you can decide.",
    ],
    heroImage: "/images/categories/clothing-v3.webp",
  },
  {
    slug: "pune",
    name: "Pune",
    aliases: ["pune", "pimpri-chinchwad", "pimpri chinchwad", "pimpri", "chinchwad"],
    seoTitle: "Donate Clothes Online in Pune, Near You",
    seoDescription:
      "Where to donate old clothes, books and furniture in Pune: offer or list them online for free, then hand them over in person to a verified person or NGO.",
    tagline: "Give from Pune to verified needs",
    intro: [
      "To donate clothes in Pune, pick a verified request near you, offer clean clothes that match it, and agree a handover with the receiver. It is free, and it works the same way across Pune and Pimpri-Chinchwad.",
      "Pune is a city of students, and every academic year leaves behind textbooks, stationery, laptops and clothes that someone else could use. CauseKind connects you with a verified person or NGO who has asked for that item.",
      "Education requests are among the most common on CauseKind: a laptop for a computer science student, books for the new syllabus, a school bag before term starts. Each request says what is needed, how many, and why, and is checked before it goes live.",
      "There is no pickup service. For a request near you, you and the receiver agree a handover place and time on CauseKind. For one further away, you can buy the item new and ship it to the address the receiver shares once your offer is accepted.",
    ],
    faqs: [
      { question: "Where Can I Donate Old Clothes in Pune?", answer: "Offer them to a verified person or NGO in Pune who has asked for clothes on CauseKind. If nothing on this page matches, list your clothes with two photos and the sizes, and we look for someone who needs them within about 10 km." },
      { question: "What Can Students Leaving Pune Donate?", answer: "Before you vacate a hostel or flat, sort out textbooks, a study table and chair, utensils, bedding and clothes. List them two to three weeks before you leave, because furniture takes the longest to hand over." },
      { question: "Is There Clothes Donation Pickup in Pune?", answer: "CauseKind has no pickup service in Pune. You and the receiver choose the time and place, and the receiver may agree to collect from you." },
    ],
    heroImage: "/images/categories/education-v3.webp",
  },
  {
    slug: "delhi",
    name: "Delhi NCR",
    aliases: ["delhi", "new delhi", "noida", "greater noida", "gurgaon", "gurugram", "ghaziabad", "faridabad"],
    seoTitle: "Donate Clothes Online in Delhi NCR, Near You",
    seoDescription:
      "Where to donate old clothes and woollens in Delhi, Noida and Gurgaon: offer or list them online free, then hand them over to a verified person or NGO.",
    tagline: "Give from Delhi NCR to verified needs",
    intro: [
      "To donate clothes in Delhi, choose a verified request near you, offer clean clothes that match it, and agree a handover with the receiver. It is free, and it covers Noida, Gurgaon, Ghaziabad and Faridabad as well.",
      "Delhi winters are hard on families without warm clothing, and every year the need for sweaters, jackets and blankets rises from November. If your cupboard in Delhi, Noida or Gurgaon has woollens you no longer wear, CauseKind lets you give them to a verified person or NGO who has asked for them.",
      "NCR is spread across several cities, so CauseKind looks for requests within about 10 km of you first. A request in Noida might be closer to someone in East Delhi than one across town in Dwarka, and CauseKind shows the distance on every request before you offer anything.",
      "There is no pickup service. You and the receiver agree a time and a safe public place on CauseKind, or you can buy the item new and ship it to the address the receiver shares after accepting your offer. If you would rather give money, donations to Sahas Charitable Trust are 80G-eligible; item donations are not.",
    ],
    faqs: [
      { question: "Which Winter Clothes Should I Donate in Delhi?", answer: "Sweaters, jackets, shawls, caps, socks and blankets that are clean, dry and still warm. Give them in November or December if you can, before the coldest weeks. If a zip is broken or the wool has holes, repair it first." },
      { question: "Where Can I Donate Old Clothes Near Me?", answer: "Check the open requests in your city on CauseKind and offer your clean, wearable clothes to a verified person or NGO who has asked for them. Once your offer is accepted, you hand them over in person at a place you both agree." },
      { question: "How Does Cloth Donation Online Work?", answer: "You list or offer your clothes online on CauseKind, and a verified person or NGO accepts what they need. The clothes themselves are handed over in person or, for a new item, shipped to the address shared with you." },
      { question: "Is There Old Clothes Donation Pickup Near Me, Open Now?", answer: "CauseKind has no pickup service, but you can offer your old clothes online at any time to verified people and NGOs near you in Delhi NCR. Once your offer is accepted, you agree a time and a safe place to hand them over yourselves." },
      { question: "Where Can I Give My Old Clothes for Money?", answer: "CauseKind does not buy old clothes: giving is free and you are not paid for the items. If your clothes are clean and wearable, you can give them to a verified person or NGO who has asked for them." },
    ],
    heroImage: "/images/categories/livelihood-v3.webp",
  },
  {
    slug: "hyderabad",
    name: "Hyderabad",
    aliases: ["hyderabad", "secunderabad", "cyberabad", "rangareddy", "ranga reddy"],
    seoTitle: "Donate Clothes Online in Hyderabad, Near You",
    seoDescription:
      "Where to donate old clothes in Hyderabad and Secunderabad: offer or list them online for free, then hand them over in person to a verified person or NGO.",
    tagline: "Give from Hyderabad to verified needs",
    intro: [
      "For clothes donation in Hyderabad, choose a verified request near you, offer clean and wearable clothes that match it, and hand them over to the receiver. It is free, and Secunderabad is covered too.",
      "Hyderabad's tech offices refresh their devices often, and many homes in the twin cities have an old laptop, tablet or phone that still works. For a student preparing for exams or a young person learning a skill, that device can be the difference. CauseKind connects it with a verified person who has asked for one.",
      "It is not only electronics. Requests also cover school books, uniforms, kitchen utensils and furniture for families setting up a home again. Every request says what is needed, how many, and why, and is checked before it is shown to donors.",
      "There is no pickup service. When the request is near you in Hyderabad or Secunderabad, you and the receiver agree the handover on CauseKind. When it is further away, you can buy the item new and ship it straight to the address they share after accepting. Before giving a device, back up and wipe your data.",
    ],
    faqs: [
      { question: "Where Can I Make an Old Clothes Donation in Hyderabad?", answer: "Give them to a verified person or NGO who has asked for clothes on CauseKind. If no request on this page fits, list your clothes with two photos and the sizes, and we look for someone who needs them within about 10 km." },
      { question: "Which Clothes Are Useful in Hyderabad?", answer: "Light cotton clothes are useful for most of the year, and children's clothes and school uniforms are needed in exact sizes. Add a light sweater or shawl for winter mornings. Leave out anything torn, stained or damp." },
      { question: "How Do I Hand Over Clothes Across a Big City Like Hyderabad?", answer: "Start with requests close to you, since CauseKind shows the distance before you offer. Then agree a busy public place that both of you can reach easily, such as a metro station entrance, and share the 6-digit code only when you hand over the bag." },
    ],
    heroImage: "/images/categories/medical-aid-v3.webp",
  },
  {
    slug: "chennai",
    name: "Chennai",
    aliases: ["chennai", "madras", "tambaram", "avadi"],
    seoTitle: "Donate Clothes Online in Chennai, Near You",
    seoDescription:
      "Where to donate old clothes in Chennai: offer or list them online for free, then hand them over in person to a verified person or NGO.",
    tagline: "Give from Chennai to verified needs",
    intro: [
      "When heavy rain floods parts of Chennai, families can lose clothes, bedding, utensils and school books in a single night. Rebuilding a household takes far more than the first week of relief, and CauseKind lets you help with the specific items a verified family has asked for.",
      "Outside the monsoon, requests come from students, working families and NGOs across the city and beyond: a table and chair for studying, a pressure cooker, cotton clothes that suit the heat. Give items that are clean and usable, the kind you would hand to a neighbour.",
      "There is no pickup service. You and the receiver agree a handover time and place on CauseKind, or you can choose to buy a new item and ship it to the address the receiver shares after accepting your offer. CauseKind never charges for items and never handles the money for them.",
    ],
    faqs: [
      { question: "Where Can I Donate Old Clothes in Chennai?", answer: "Start on this page: offer your clothes to an open request if one fits. If there is none, list the clothes with photos and sizes, and you will hear from us when a verified person or NGO near you needs them." },
      { question: "Is There Clothes Donation Pickup in Chennai?", answer: "CauseKind has no pickup service in Chennai. You and the receiver choose the time and place in the app, and the receiver may agree to collect the clothes from you." },
      { question: "Which Clothes Are Useful in Chennai?", answer: "Light cotton clothes are useful all year, along with school uniforms in exact sizes. Before the north-east monsoon, from October, raincoats, towels and dry bedsheets help too. Leave out anything torn, stained or damp." },
    ],
    heroImage: "/images/categories/furniture-v3.webp",
  },
  {
    slug: "kolkata",
    name: "Kolkata",
    aliases: ["kolkata", "calcutta", "howrah", "hooghly", "hugli", "serampore", "chandannagar", "salt lake", "bidhannagar"],
    seoTitle: "Donate Clothes Online in Kolkata, Near You",
    seoDescription:
      "Where to donate old clothes in Kolkata and Howrah: offer or list them online for free, then hand them over in person to a verified person or NGO.",
    tagline: "Give from Kolkata to verified needs",
    intro: [
      "Kolkata's neighbourhoods have a long habit of passing things on: school books to a younger cousin, a sari to a neighbour, a cycle to the next child in the lane. CauseKind keeps that habit going, connecting what you no longer use with a verified person or NGO who has asked for it.",
      "Requests here are not limited to the city itself. Howrah and the Hooghly district across the river are part of this page, and many needs come from smaller towns in West Bengal where the right item is harder to find. Each request shows its location, so you always know where your item is going.",
      "There is no pickup service. For a request near you, you and the receiver agree a time and a safe public place on CauseKind. For one further away, you can buy the item new and ship it to the address the receiver shares after accepting. Donating money instead? Gifts to Sahas Charitable Trust are 80G-eligible; items are not.",
    ],
    faqs: [
      { question: "Where Can I Donate Clothes in Kolkata?", answer: "You can donate clothes in Kolkata through CauseKind to a verified person or NGO who has asked for them. It is free to use and there is no pickup service, so you agree the handover yourselves." },
      { question: "How Does Old Clothes Donation Work in Kolkata?", answer: "Sort and wash the clothes, offer them to a request that matches, and wait for the receiver to accept. Then agree a busy public place, such as a metro station, and share the handover code only when you give the bag." },
      { question: "Is There Clothes Donation Pickup in Kolkata?", answer: "CauseKind does not run a pickup service in Kolkata or Howrah. The receiver may agree to collect from you, or you can meet halfway." },
    ],
    heroImage: "/images/categories/relief-v3.webp",
  },
  {
    slug: "lucknow",
    name: "Lucknow",
    aliases: ["lucknow", "barabanki"],
    seoTitle: "Donate Clothes Online in Lucknow, Near You",
    seoDescription:
      "Where to donate old clothes in Lucknow and Barabanki: offer or list them online for free, then hand them over in person to a verified person or NGO.",
    tagline: "Give from Lucknow to verified needs",
    intro: [
      "Many of the families who ask for help on CauseKind live in the towns and villages around Lucknow rather than in the city itself. Barabanki, just east of Lucknow, is included on this page, so if you live in the city you may be closer to a verified need than you think.",
      "Typical requests from the region are practical: school books and bags for children, warm clothing before winter, a fan or utensils for a household. Every request is checked before it goes live and says exactly what is needed, so you can give the one item that helps instead of a bag of things that may not.",
      "There is no pickup service. You and the receiver agree a handover time and place on CauseKind, or you can buy the item new and have it shipped to the address the receiver shares after accepting your offer. CauseKind never takes payment for items.",
    ],
    faqs: [
      { question: "Where Can I Donate Old Clothes in Lucknow?", answer: "Check the requests on this page, which also cover Barabanki, and offer clothes that match the size and season asked for. No match? List what you have, and we look for a verified person or NGO within about 10 km." },
      { question: "Which Winter Clothes Help Most in Lucknow?", answer: "Sweaters, shawls, caps, socks and blankets that are clean, dry and still warm. December and January are the coldest months, so offer woollens as early in the season as you can." },
      { question: "Is There Clothes Donation Pickup in Lucknow?", answer: "CauseKind has no pickup service in Lucknow. You and the receiver agree the time and place, and the receiver may be able to collect from you." },
    ],
    heroImage: "/images/categories/household-v3.webp",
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
