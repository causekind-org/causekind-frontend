import { ALL_REQUEST_CATEGORIES, CATEGORY_VISUALS } from "./categoryVisuals";

/**
 * Editorial layer over the nine request categories.
 *
 * `categoryVisuals.ts` owns what a category *looks* like; this owns what it
 * *means* — what is genuinely useful to donate, what a donee will end up having
 * to throw away, and how to prepare an item before handing it over.
 *
 * `name` is the canonical category string and the only value that may ever
 * reach the API. `slug` exists purely for URLs and is derived from the name,
 * never the other way round — see `categoryBySlug`.
 */
export type InKindCategory = {
  /** English search title (the root template appends " | CauseKind"). */
  seoTitle: string;
  /** English meta description, 140-160 characters. */
  seoDescription: string;
  /** Canonical name — must appear verbatim in ALL_REQUEST_CATEGORIES. */
  name: string;
  /** URL segment only. Never sent to the backend. */
  slug: string;
  /** Page H1 when it should say more than the name (e.g. "Donate Clothes Near You"). */
  h1?: string;
  tagline: string;
  /** First draft intro (not shown: it repeated the lists). Kept for reference. */
  guideIntro: string;
  /** Approved card text under "Donation Guidelines"; the card renders only when set. */
  guideCard?: string;
  intro: string;
  goodToDonate: string[];
  avoid: string[];
  preparation: string[];
  quote: { text: string; attribution: string };
};

export const IN_KIND_CATEGORIES: InKindCategory[] = [
  {
    name: "Medical aid",
    slug: "medical-aid",
    seoTitle: "Medical Help Donation: Donate for Healthcare",
    seoDescription: "Donate wheelchairs, walkers, BP monitors and in-date medical consumables directly to verified people and NGOs near you. See current requests on CauseKind.",
    tagline: "Help for moving around, resting and staying healthy.",
    guideIntro:
      "Donate Medical Help Near You: medical help covers mobility, comfort and health-related support. People here ask for things like wheelchairs, walkers and crutches, hospital beds and pressure-relief mattresses, and everyday devices such as nebulisers, blood pressure monitors and glucometers. Hearing aids, spectacles and mobility ramps are also useful. Consumables such as adult diapers or dressings help most when they are unopened and still in date. Before you give, check that the device has all its parts and still works properly. Please do not offer prescription medicines of any kind, opened or expired consumables, or devices with cracked frames, seized wheels or missing safety straps. Anything that needs a prescription fitting, such as used orthotics, also should not be offered.",
    guideCard:
      "Give medical items with care. People use these every day to move, rest and check their health, so safety matters most here. When you list an item, write its model, size and how old it is. Say if it needs batteries or a charger, or has a weight limit. Give the user guide if you have it. Clean every part that touches the body, check that it works, and say honestly if anything is worn or repaired.",    intro:
      "Medical needs cannot wait. A wheelchair that comes three weeks late means someone stayed at home for three weeks. Condition matters most here: a walking aid that breaks when used is worse than none.",
    goodToDonate: [
      "Wheelchairs, walkers and crutches with all parts",
      "Hospital beds and air mattresses",
      "Nebulisers, BP machines and sugar test machines that still work",
      "Hearing aids, spectacles and ramps",
      "Unopened, not expired items like adult diapers or bandages",
    ],
    avoid: [
      "Any medicines. We are not allowed to pass these on",
      "Opened or expired items",
      "Items with cracked frames, stuck wheels or missing safety straps",
      "Anything a doctor must fit, like used shoe inserts",
    ],
    preparation: [
      "Wipe every part that touches the skin",
      "Test the folding, brakes and wheels with real weight",
      "Give the charger, user guide and any spare parts",
      "Take photos from three sides, including any damage",
      "Say clearly what does not work",
    ],
    quote: {
      text: "A wheelchair lying unused in a spare room is someone's freedom, waiting.",
      attribution: "CauseKind",
    },
  },
  {
    name: "Education",
    slug: "education",
    seoTitle: "Book Donation: Donate Books Near You",
    seoDescription: "Donate for education: give books, textbooks, stationery and school bags directly to verified students, families and NGOs near you. See requests on CauseKind.",
    tagline: "Books, stationery and things needed for school.",
    guideIntro:
      "Donate Books & Stationery: education requests are for books, stationery and the tools of a school day. Students ask for textbooks and guides for their current syllabus, unused notebooks, pens, geometry boxes and art supplies, and school bags with working zips and intact straps. Uniforms in common sizes help when they are cleaned and pressed, and calculators, drawing boards and lab equipment are often needed too. Story books and reference books are welcome in any local language. To make sure your donation is used, avoid textbooks from an older syllabus or a different board, books with heavy highlighting, missing pages or filled-in exercises, half-used notebooks and dried-out pens, and uniforms with a school crest that will not match the student's school.",
    guideCard:
      "A student with the right books at the start of the school year can keep up in class. Before you give, read the request and match it: the class, subject, board and language all matter. Put books together by class or subject, say how many you have, and say if workbooks or guides are included. A clear photo of the covers helps the family check it is the right book. Wipe everything and check for loose pages.",
    intro:
      "Most school needs come at the start of the school year and before exams. A school bag in June is worth more than the same bag in October. Match the syllabus and class if you can. The right book for the wrong board helps nobody.",
    goodToDonate: [
      "Textbooks and guides for this year's syllabus",
      "New notebooks, pens, geometry boxes and art things",
      "School bags with working zips and good straps",
      "Uniforms in common sizes, washed and ironed",
      "Calculators, drawing boards and lab things",
      "Story books and reference books in any language",
    ],
    avoid: [
      "Textbooks from an old syllabus or a different board",
      "Books with lots of marking, missing pages or filled-in exercises",
      "Half-used notebooks and dry pens",
      "Uniforms with a school logo that will not match",
    ],
    preparation: [
      "Write the board, subject and class on every textbook",
      "Rub out pencil marks, and say if there is ink writing",
      "Keep sets together so they arrive complete",
      "Check that nothing personal is written inside",
    ],
    quote: {
      text: "The book you have finished is the book someone else is waiting to start.",
      attribution: "CauseKind",
    },
  },
  {
    name: "Livelihood",
    slug: "livelihood",
    seoTitle: "Donate Livelihood Tools Near You",
    seoDescription: "Donate sewing machines, tools and work equipment that help people earn a living. Give directly to verified people and NGOs near you on CauseKind.",
    tagline: "Tools that help someone earn money.",
    guideIntro:
      "Donate Livelihood Tools Near You: livelihood requests are for tools that let someone earn rather than receive. People ask for sewing machines, overlockers and tailoring equipment, hand tools and power tools for carpentry, masonry or repair, and commercial-grade kitchen equipment for food vendors. Small traders often need carts, crates and weighing scales, and working laptops help with freelance or data-entry work. Salon, embroidery and craft equipment is useful as well. A tool only helps if it is complete, so please avoid items missing the bit, blade, foot or attachment that makes them usable, machines that need a part no longer made, and power tools with damaged cords or missing guards. Hobby-grade equipment is not suitable when the request is clearly for daily commercial use.",
    guideCard:
      "The right tool can help someone earn every month for years. Read the request carefully: people asking for work tools usually know exactly what they need. Write the brand, model and age, and say how well it works. Give every part and attachment, and the user guide or model number. If a small repair is needed, say so, or fix it if you can.",
    intro:
      "These gifts last the longest. A sewing machine is not a one-time gift. It is money coming in every month for years. These requests are usually exact, because the person already knows the work and knows which tool is missing.",
    goodToDonate: [
      "Sewing machines and tailoring tools",
      "Hand tools and power tools for carpentry, building or repair",
      "Strong kitchen tools for food sellers",
      "Carts, crates and weighing scales for small shops",
      "Working laptops for online or typing work",
      "Salon, embroidery and craft tools",
    ],
    avoid: [
      "Tools missing a blade, part or attachment needed to use them",
      "Machines needing a part that is no longer made",
      "Power tools with damaged wires or missing guards",
      "Light home tools when the request is clearly for daily work",
    ],
    preparation: [
      "Run the machine once and say how it worked",
      "Give all blades, belts, spools and attachments you have",
      "Give the user guide, or the model number",
      "Get it repaired if it needs only a small fix",
    ],
    quote: {
      text: "Give someone a thing and you help once. Give someone their work back and they can stand on their own.",
      attribution: "CauseKind",
    },
  },
  {
    name: "Relief",
    slug: "relief",
    seoTitle: "Donate Relief Supplies Near You",
    seoDescription: "Donate blankets, tarpaulins, mosquito nets, solar lamps and sealed hygiene items directly to verified people and NGOs near you. See requests on CauseKind.",
    tagline: "Basic things for families going through an emergency.",
    guideIntro:
      "Donate Relief Supplies Near You: relief requests are for essentials that families need in the middle of an emergency. The most useful items are blankets, bedsheets, towels and mats, tarpaulins, mosquito nets and basic shelter material, and cooking vessels, stoves and water containers. Torches, batteries, power banks and solar lamps help when power is out, and sealed hygiene items such as soap, sanitary pads and toothbrushes are always needed. Sturdy footwear and weather-appropriate outerwear also make a real difference. Please do not send perishable or home-cooked food, anything damp, mildewed or stored in a flooded space, or single fragile items that will not survive transport. Used personal hygiene products of any kind should not be offered.",
    guideCard:
      "Families in an emergency need simple, useful things quickly. A clean blanket today is better than a perfect one next month. Read the request and give what is asked for. Wash and dry everything, pack it in one strong, waterproof bag, and write what is inside. Reply quickly. Emergency needs cannot wait.",
    intro:
      "These requests come from families who have lost most of what they had, in a flood, a fire, losing their home or a sudden illness. Speed matters more than quality here. A clean blanket today is worth more than a great one next month.",
    goodToDonate: [
      "Blankets, bedsheets, towels and mats",
      "Tarpaulins, mosquito nets and basic shelter things",
      "Cooking pots, stoves and water containers",
      "Torches, batteries, power banks and solar lamps",
      "Sealed hygiene items like soap, sanitary pads and toothbrushes",
      "Strong footwear and clothes for the weather",
    ],
    avoid: [
      "Food that goes bad, or home-cooked food",
      "Anything damp, with fungus, or kept in a flooded place",
      "Single fragile things that may break on the way",
      "Used personal hygiene items of any kind",
    ],
    preparation: [
      "Wash and fully dry cloth items. Damp bedding grows fungus",
      "Pack in one sealed, waterproof bag, not loose pieces",
      "Write what is inside so it does not need to be opened",
      "Reply quickly. Emergency needs cannot wait",
    ],
    quote: {
      text: "In an emergency, nobody is waiting for the perfect thing. They are waiting for something dry.",
      attribution: "CauseKind",
    },
  },
  {
    name: "Household",
    slug: "household",
    seoTitle: "Donate Household Items Near You",
    seoDescription: "Donate kitchen utensils, appliances and everyday household items directly to verified families and NGOs near you. See current requests on CauseKind.",
    tagline: "Everyday things that make a room a home.",
    guideIntro:
      "Donate Household Items Near You: household requests are for the daily-use items that make a room a home. Families ask for cookware, pressure cookers, utensils and cutlery, bedding, pillows, curtains and floor mats, and storage containers, shelves and organisers. Small appliances such as fans, irons and mixers are welcome when they are in working order, and buckets, mops and basic cleaning equipment are often needed. Check items before you list them: avoid chipped or cracked crockery, non-stick pans with a flaking coating, pillows and mattresses with stains or a lasting smell, and appliances that trip a socket or run hot. If a set is incomplete, say clearly what is missing so the receiver knows what they are getting.",
    guideCard:
      "Household things help families set up and run a home. Give items that are clean, complete and working. Say how many pieces are in a set and if anything is missing. Wash everything that touches food, and switch on appliances to check they work. Wrap anything that can break.",
    intro:
      "These requests often come after moving house, a marriage or a first home. They are simple and useful: something to cook in, something to sleep on, something to keep things in.",
    goodToDonate: [
      "Pots, pressure cookers, utensils and spoons",
      "Bedsheets, pillows, curtains and floor mats",
      "Storage boxes, shelves and racks",
      "Fans, irons, mixers and other small appliances that work",
      "Buckets, mops and cleaning things",
    ],
    avoid: [
      "Chipped or cracked plates and non-stick pans with peeling coating",
      "Pillows and mattresses with stains or a bad smell",
      "Appliances that spark, trip the switch or get too hot",
      "Sets with missing pieces, sent without saying so",
    ],
    preparation: [
      "Wash and dry everything that touches food",
      "Switch on each appliance and let it run for a few minutes",
      "Count the pieces in a set and write the number",
      "Wrap anything that can break",
    ],
    quote: {
      text: "A house becomes a home when there is something to cook in and something to sleep on.",
      attribution: "CauseKind",
    },
  },
  {
    name: "Furniture",
    slug: "furniture",
    h1: "Donate Furniture Near You",
    seoTitle: "Donate Furniture Near You: Sofa, Bed, Chairs",
    seoDescription: "Donate a sofa, couch, bed, dining table or chairs to verified families and NGOs near you. See current furniture requests on CauseKind.",
    tagline: "Beds, chairs, tables and cupboards with many years left.",
    guideIntro:
      "Donate Furniture Near You: furniture requests are for beds, chairs, tables and storage that still have years of use left. People ask for beds, cots and mattresses that are clean and structurally sound, chairs, tables and desks with all legs true, and wardrobes, cupboards and shelving units. Sofas are welcome when the frame is intact and the upholstery is unstained, and flat-pack items are useful if you still have the fittings. Please avoid anything with woodworm, termite damage or signs of pests, water-damaged particleboard that will not survive another move, mattresses with stains, tears or a bed-bug history, and glass tops with chips or edge cracks. Be clear about size and weight so the receiver can plan how to collect it.",
    guideCard:
      "Big items are hard to move, so be clear and honest. Write the real size and weight, and say if two people can lift it. Check it is strong, clean and free from insects or water damage. Take apart flat-pack furniture and keep the screws in a bag stuck to it. Say if you can help load it.",
    intro:
      "For furniture, moving it decides everything. Someone with no vehicle cannot take a big cupboard, however good it is. Say the size and weight clearly. A listing that says “two people can lift this” finds a match much faster.",
    goodToDonate: [
      "Beds, cots and mattresses that are clean and strong",
      "Chairs, tables and desks with all legs steady",
      "Cupboards and shelves",
      "Sofas with a strong frame and no stains",
      "Flat-pack furniture with all its screws and fittings",
    ],
    avoid: [
      "Anything with termites, woodworm or insects",
      "Board furniture damaged by water. It will break when moved",
      "Mattresses with stains, tears or bed bugs",
      "Glass tops with chips or cracks",
    ],
    preparation: [
      "Measure it and write the real size and weight",
      "Take apart flat-pack furniture and keep the screws in a bag",
      "Clean the cushions and check the seams and bottom",
      "Say clearly if you can help load it",
    ],
    quote: {
      text: "Most furniture lasts longer than the room it was bought for. It just needs to find its next room.",
      attribution: "CauseKind",
    },
  },
  {
    name: "Clothing",
    slug: "clothing",
    h1: "Donate Clothes Near You",
    seoTitle: "Donate Clothes Near You: Verified People & NGOs",
    seoDescription: "Donate clothes for free to verified people and NGOs near you. Clean, wearable clothes for children, women and men, handed over in person on CauseKind.",
    tagline: "Clean clothes for every age and season.",
    guideIntro:
      "Donate Clothes Near You: clothing requests are for clean, wearable clothes for every age and season. Everyday wear in good repair, washed and folded, is always useful, and children's and infant clothing is needed often. Season-appropriate outerwear such as sweaters, jackets and shawls helps in colder months, and footwear with life left in the sole should be paired and tied together. Uniforms, workwear and modest-wear in common sizes are also requested. Please avoid torn, stained, faded or stretched-out garments, underwear and swimwear unless they are brand new and sealed, odd shoes or shoes with worn-through soles, and heavily seasonal items sent long before or after their season.",
    guideCard:
      "Give clothes you would happily wear yourself. Wash and dry everything, sort by size, and write the sizes in your listing. Check all pockets. Keep shoe pairs tied together. Pack clothes folded in a sealed bag so they arrive clean and dry.",
    intro:
      "Clothes are given the most, and are often used just to empty a cupboard. Ask yourself honestly: would I wear this outside tomorrow? If not, it should go for recycling, not on CauseKind.",
    goodToDonate: [
      "Everyday clothes in good condition, washed and folded",
      "Clothes for children and babies, which are needed the most",
      "Warm clothes for the season, like sweaters, jackets and shawls",
      "Shoes with good soles, in pairs and tied together",
      "Uniforms, work clothes and simple clothes in common sizes",
    ],
    avoid: [
      "Torn, stained, faded or stretched clothes",
      "Underwear and swimwear, unless new and sealed",
      "Single shoes, or shoes with worn-out soles",
      "Season clothes sent months after the season",
    ],
    preparation: [
      "Wash and fully dry everything before listing",
      "Sort by size and age, and write the sizes",
      "Check every pocket",
      "Pack folded in a sealed bag so nothing arrives creased or damp",
    ],
    quote: {
      text: "If you would not wear it outside tomorrow, it is not a gift. It is just getting rid of it.",
      attribution: "CauseKind",
    },
  },
  {
    name: "Electronics",
    slug: "electronics",
    seoTitle: "Laptop Donation: Donate Laptops & Phones",
    seoDescription: "Donate working laptops, phones and tablets to verified students and NGOs near you. See current requests and how to wipe your data first on CauseKind.",
    tagline: "Working phones, laptops and appliances with life left.",
    guideIntro:
      "Donate Laptops & Electronics: electronics requests are for working phones, laptops and appliances with real life left in them. Students and families ask for phones and tablets that hold a charge and are fully factory reset, laptops in working order with their charger, and televisions, monitors and speakers that power on cleanly. Kitchen appliances such as mixers, kettles and induction plates are useful too, along with cables, chargers and adapters that are clearly labelled. Before you give, sign out of your accounts: a device still locked to you cannot be used. Avoid swollen, leaking or badly worn batteries, cracked screens, frayed cables or damaged charging ports, and say so if a device has not been powered on for a long time.",
    guideCard:
      "A working device can help a student join online classes, help someone apply for jobs or keep a family in touch. Write the model, its age, how long the battery lasts and whether the charger is included. Add a clear photo of it switched on and say honestly what does not work. Before you give it, save your data, sign out of every account, reset it and clean it. A device still linked to your account cannot be used by anyone else.",
    intro:
      "Electronics have two risks: your personal data, and a device that stops working a week later. You can fix both in ten minutes. Reset it, test it, and give the charger.",
    goodToDonate: [
      "Phones and tablets that charge well and are fully reset",
      "Working laptops, with the charger",
      "TVs, monitors and speakers that switch on properly",
      "Kitchen appliances like mixers, kettles and induction stoves",
      "Cables, chargers and adapters, clearly labelled",
    ],
    avoid: [
      "Devices still locked to your account. A locked phone is useless",
      "Swollen, leaking or very weak batteries",
      "Cracked screens, damaged wires or broken charging points",
      "Anything not switched on for over a year, unless you say so",
    ],
    preparation: [
      "Save your data, sign out of every account, then reset it",
      "Take out the SIM and memory cards, and check twice",
      "Switch it on and write the real battery condition and any faults",
      "Give the charger and cable. A laptop without one is only half a laptop",
    ],
    quote: {
      text: "Sign out before you give it. A device still linked to your account is a problem, not a gift.",
      attribution: "CauseKind",
    },
  },
  {
    name: "Sports",
    slug: "sports",
    h1: "Donate Sports Equipment Near You",
    seoTitle: "Sports Equipment Donation Near You",
    seoDescription: "Donate bats, balls, bicycles, sports shoes and indoor games in playable condition directly to verified people and NGOs near you. See requests on CauseKind.",
    tagline: "Sports things, cycles and exercise items for kids and adults.",
    guideIntro:
      "Donate Sports Equipment Near You: sports requests are for gear, cycles and fitness equipment for children and adults. People ask for bats, balls, racquets and team equipment in playable condition, bicycles with sound brakes, true wheels and inflated tyres, and fitness equipment such as dumbbells, mats and resistance bands. Sports shoes and kit that have been outgrown rather than worn out are welcome, as are carrom boards, chess sets and other indoor games. Safety comes first: please avoid helmets and protective gear that have taken an impact, cracked bats, delaminated racquets or perished rubber, and cycles that need repairs worth more than the cycle. Do not give anything where a failure during use could cause an injury.",
    guideCard:
      "Sports things help young players, schools and coaching groups who have talent but no equipment. Check that everything is safe and the right size. Clean it and write the size clearly. Never give helmets or safety gear that has been hit hard, even if it looks fine. Pump the tyres and test the brakes on cycles.",
    intro:
      "These requests come from schools, coaching groups and young players who have the skill but not the equipment. Size and safety matter most. Things a child has outgrown are perfect. Worn-out safety gear never is.",
    goodToDonate: [
      "Bats, balls, rackets and team equipment that can still be used",
      "Cycles with good brakes, straight wheels and filled tyres",
      "Exercise things like dumbbells, mats and bands",
      "Sports shoes and kit that are outgrown, not worn out",
      "Carrom boards, chess sets and indoor games",
    ],
    avoid: [
      "Helmets and safety gear that have been hit hard. They do not protect twice",
      "Cracked bats, broken rackets or old, cracked rubber",
      "Cycles that need repairs costing more than the cycle",
      "Anything that could hurt someone if it breaks while being used",
    ],
    preparation: [
      "Pump the tyres and test the brakes before listing a cycle",
      "Clean the kit and write the size clearly",
      "Check safety gear for small cracks, and be strict",
      "Give pumps, covers, grips and any spare parts",
    ],
    quote: {
      text: "Talent is everywhere. Equipment is not. That is the gap we want to close.",
      attribution: "CauseKind",
    },
  },
];

// Fail at import rather than rendering a blank page: every editorial entry must
// map onto a real request category and a real visual, and slugs must be unique.
// If someone adds a tenth category to ALL_REQUEST_CATEGORIES, this is what tells
// them the discovery pages need an entry too.
{
  const seen = new Set<string>();
  for (const c of IN_KIND_CATEGORIES) {
    if (!ALL_REQUEST_CATEGORIES.includes(c.name)) {
      throw new Error(`inKindCategories: "${c.name}" is not in ALL_REQUEST_CATEGORIES`);
    }
    if (!CATEGORY_VISUALS[c.name]) {
      throw new Error(`inKindCategories: "${c.name}" has no CATEGORY_VISUALS entry`);
    }
    if (seen.has(c.slug)) {
      throw new Error(`inKindCategories: duplicate slug "${c.slug}"`);
    }
    seen.add(c.slug);
  }
  const missing = ALL_REQUEST_CATEGORIES.filter(
    (n) => !IN_KIND_CATEGORIES.some((c) => c.name === n)
  );
  if (missing.length > 0) {
    throw new Error(`inKindCategories: no editorial entry for ${missing.join(", ")}`);
  }
}

/**
 * The single slug → canonical name resolver. A URL slug must never reach the
 * API; callers take `.name` from the result and pass that instead.
 */
export function categoryBySlug(slug: string): InKindCategory | undefined {
  return IN_KIND_CATEGORIES.find((c) => c.slug === slug);
}

/**
 * The inverse: canonical name → URL slug. Kept here beside `categoryBySlug` so
 * the name↔slug mapping has exactly one home — a caller deriving its own with
 * `toLowerCase().replace(/ /g, "-")` would happen to be right today and would
 * break silently the first time a category name stops being slug-shaped.
 *
 * Returns `undefined` for a name with no editorial entry. The load-time
 * validation above means that cannot happen for a real request category, so a
 * caller may treat `undefined` as "do not link" rather than an error.
 */
export function slugForCategory(name: string): string | undefined {
  return IN_KIND_CATEGORIES.find((c) => c.name === name)?.slug;
}

export const IN_KIND_SLUGS = IN_KIND_CATEGORIES.map((c) => c.slug);
