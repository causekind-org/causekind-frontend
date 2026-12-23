import type { IconType } from "react-icons";
import {
  PiAmbulanceDuotone, PiBasketDuotone, PiBathtubDuotone, PiBedDuotone, PiBoneDuotone, PiBookOpenTextDuotone, PiBowlFoodDuotone, PiBriefcaseDuotone, PiCalendarCheckDuotone, PiCarrotDuotone, PiChalkboardTeacherDuotone, PiChatsCircleDuotone, PiCookingPotDuotone, PiDoorOpenDuotone, PiDropDuotone, PiFootprintsDuotone, PiForkKnifeDuotone, PiGraduationCapDuotone, PiGrainsDuotone, PiHandDuotone, PiHandHeartDuotone, PiHandshakeDuotone, PiHeartbeatDuotone, PiHospitalDuotone, PiHouseLineDuotone, PiLaptopDuotone, PiMicroscopeDuotone, PiPackageDuotone, PiPawPrintDuotone, PiPencilSimpleDuotone, PiPillDuotone, PiPlantDuotone, PiReceiptDuotone, PiShieldCheckDuotone, PiStethoscopeDuotone, PiSyringeDuotone, PiTShirtDuotone, PiTentDuotone, PiUsersThreeDuotone, PiWheelchairDuotone,
} from "react-icons/pi";
import { CAUSES, type CauseSlug } from "./causes";

/**
 * What each cause says to a donor, by cause and by amount (owner brief, 2026-12-15).
 *
 * The rule for this file: copy is qualitative. No beneficiary counts, unit costs, percentages,
 * outcomes or urgency are written here. A number about impact may only reach the page through
 * VERIFIED_IMPACT below, which holds figures an NGO has documented (budget, invoice or programme
 * cost) with its source and date. causeStories.test.ts fails if a digit sneaks into the copy.
 */

/** Phosphor duotone icons: two-tone, so they read as small illustrations rather than line art. */
export type ImpactItem = { Icon: IconType; label: string; art?: string };
/** Support items carry a picture: a 3D object from Microsoft Fluent Emoji (MIT), in public/images/monthly-pledge/items. */
export type SupportItem = ImpactItem & { art: string };
export const artSrc = (art: string) => `/images/monthly-pledge/items/${art}.webp`;

/** One amount band: the message and the three things the money can go towards. */
export type AmountStory = { title: string; body: string; supports: [SupportItem, SupportItem, SupportItem] };

export type Band = 1000 | 3000 | 5000;

export type CauseStory = {
  slug: CauseSlug;
  /** The emotional headline for the cause. */
  headline: string;
  /** One or two sentences under the headline. */
  message: string;
  /** Name of the three-step journey, and its steps. */
  journeyName: string;
  journey: [ImpactItem, ImpactItem, ImpactItem];
  /** Messages for ₹1,000, ₹3,000 and ₹5,000; a custom amount uses the band it falls in. */
  amounts: Record<Band, AmountStory>;
  /** Who the work reaches, in plain words. */
  whoBenefits: string;
  /** Why monthly helps this cause in particular. */
  whyMonthly: string;
  /** The short line at the top of the checkout. */
  checkoutLine: string;
  /** A warm micro-message for a donor who is choosing to give. */
  thanks: string;
  /** Optional honest caveat shown with the impact card (e.g. healthcare can't promise outcomes). */
  caveat?: string;
};

/**
 * A documented cost from a participating NGO. Only these may turn an amount into a quantity on the page.
 * Empty until NGOs share verified figures; the page then falls back to qualitative copy.
 */
export type VerifiedImpact = {
  ngo: string;
  /** What one unit is, singular and plural, e.g. "school kit" / "school kits". */
  unit: string;
  unitPlural: string;
  /** Whole rupees per unit. */
  unitCost: number;
  /** The period the cost covers, e.g. "per month" or "per school year". */
  period: string;
  /** Programme and who it serves. */
  programme: string;
  /** Where the figure comes from: budget, invoice or report reference. */
  source: string;
  /** ISO date the figure was last checked. */
  updatedAt: string;
};

export const VERIFIED_IMPACT: Partial<Record<CauseSlug, VerifiedImpact[]>> = {};

export const verifiedFor = (slug: CauseSlug): VerifiedImpact | null => VERIFIED_IMPACT[slug]?.[0] ?? null;

/** The band a monthly amount belongs to: under ₹3,000 → 1000, under ₹5,000 → 3000, else 5000. */
export function bandFor(amount: number | null): Band {
  if (amount === null || amount < 3000) return 1000;
  return amount < 5000 ? 3000 : 5000;
}

export const ATTRIBUTION =
  "Delivered through verified NGO partners on CauseKind. NGOs often pool monthly gifts to run a programme, so your pledge supports the work as a whole rather than one named person. Exact costs are shown only when a partner has shared verified figures.";

const S: Record<CauseSlug, Omit<CauseStory, "slug">> = {
  "child-education": {
    headline: "Every child deserves a chance to dream.",
    message: "Behind every classroom seat is a child with dreams, curiosity and a future waiting to unfold. Your monthly support can help keep that journey going.",
    journeyName: "A learning journey",
    journey: [
      { Icon: PiBookOpenTextDuotone, label: "Learning materials" },
      { Icon: PiChalkboardTeacherDuotone, label: "Classroom access" },
      { Icon: PiGraduationCapDuotone, label: "Continued learning" },
    ],
    amounts: {
      1000: {
        title: "Help make learning a little easier.",
        body: "Your support can help provide the everyday things a child needs to learn: notebooks, stationery and books.",
        supports: [
          { Icon: PiPencilSimpleDuotone, label: "Notebooks and stationery", art: "notebook" },
          { Icon: PiBookOpenTextDuotone, label: "Books and learning materials", art: "books" },
          { Icon: PiChalkboardTeacherDuotone, label: "School essentials", art: "backpack" },
        ],
      },
      3000: {
        title: "Help a child keep moving forward.",
        body: "Steady support through the school year helps learning carry on when money at home runs short, with materials and educational help that keep coming.",
        supports: [
          { Icon: PiBookOpenTextDuotone, label: "Learning materials through the year", art: "open-book" },
          { Icon: PiUsersThreeDuotone, label: "After-school educational support", art: "abacus" },
          { Icon: PiReceiptDuotone, label: "School fees, where a programme covers them", art: "receipt" },
        ],
      },
      5000: {
        title: "Invest in a brighter tomorrow.",
        body: "Your contribution can help strengthen a child's access to learning, from fees and digital resources to a safe, steady place to study.",
        supports: [
          { Icon: PiReceiptDuotone, label: "School fees, where a programme covers them", art: "receipt" },
          { Icon: PiLaptopDuotone, label: "Digital learning resources", art: "laptop" },
          { Icon: PiChalkboardTeacherDuotone, label: "A safe place to learn", art: "school" },
        ],
      },
    },
    whoBenefits: "Children in schools and learning programmes run by verified NGO partners.",
    whyMonthly: "Learning takes time. Monthly support helps make educational assistance more consistent.",
    checkoutLine: "Your pledge is helping support a child's journey towards learning.",
    thanks: "You're helping keep a dream within reach.",
  },

  healthcare: {
    headline: "Because everyone deserves a chance to heal.",
    message: "Behind every medical need is a person and a family hoping for better days. Your consistent support can help make essential healthcare more accessible.",
    journeyName: "A care journey",
    journey: [
      { Icon: PiStethoscopeDuotone, label: "Consultation" },
      { Icon: PiMicroscopeDuotone, label: "Diagnosis" },
      { Icon: PiPillDuotone, label: "Treatment support" },
    ],
    amounts: {
      1000: {
        title: "Help make essential healthcare more accessible.",
        body: "Your support can help with essential medicines and preventive check-ups for families who find them hard to afford.",
        supports: [
          { Icon: PiPillDuotone, label: "Essential medicines", art: "pill" },
          { Icon: PiHeartbeatDuotone, label: "Preventive health check-ups", art: "stethoscope" },
          { Icon: PiPackageDuotone, label: "Basic healthcare supplies", art: "adhesive-bandage" },
        ],
      },
      3000: {
        title: "Help a family access more consistent medical support.",
        body: "Many conditions need more than one visit. Steady support can help cover consultations, tests and the follow-ups that come after.",
        supports: [
          { Icon: PiStethoscopeDuotone, label: "Doctor consultations", art: "stethoscope" },
          { Icon: PiMicroscopeDuotone, label: "Diagnostic tests", art: "microscope" },
          { Icon: PiPillDuotone, label: "Follow-up medicines", art: "pill" },
        ],
      },
      5000: {
        title: "Stand beside someone through a difficult healthcare journey.",
        body: "Your contribution can help NGO partners support treatment costs and ongoing care, so a family can face hard days with a little more security.",
        supports: [
          { Icon: PiHospitalDuotone, label: "Treatment assistance", art: "hospital" },
          { Icon: PiMicroscopeDuotone, label: "Diagnostic tests", art: "microscope" },
          { Icon: PiCalendarCheckDuotone, label: "Ongoing check-ups and care", art: "spiral-calendar" },
        ],
      },
    },
    whoBenefits: "Patients and families supported by verified health NGOs and community clinics.",
    whyMonthly: "Medical needs don't always end after one appointment. Consistent support helps programmes plan ongoing care.",
    checkoutLine: "Your pledge is helping make care easier to reach.",
    thanks: "Your kindness can help someone take an important step towards care.",
    caveat: "Your support helps people reach care. It can't promise a particular medical outcome.",
  },

  "food-hunger": {
    headline: "A meal today. More hope for tomorrow.",
    message: "For many families, putting food on the table is a daily challenge. Your monthly contribution can help make nutritious meals more accessible and reliable.",
    journeyName: "From kitchen to table",
    journey: [
      { Icon: PiGrainsDuotone, label: "Ingredients" },
      { Icon: PiCookingPotDuotone, label: "A prepared meal" },
      { Icon: PiForkKnifeDuotone, label: "Shared nourishment" },
    ],
    amounts: {
      1000: {
        title: "Help bring essential food support within reach.",
        body: "Your support can help provide rations and nutritious meals through community kitchens and NGO food programmes.",
        supports: [
          { Icon: PiBowlFoodDuotone, label: "Nutritious meals", art: "curry-rice" },
          { Icon: PiGrainsDuotone, label: "Essential ration supplies", art: "sheaf-of-rice" },
          { Icon: PiCookingPotDuotone, label: "Community kitchens", art: "pot-of-food" },
        ],
      },
      3000: {
        title: "Help provide more consistent nourishment.",
        body: "Hunger doesn't take a month off. Steady support helps food programmes keep meals and rations coming on a regular schedule.",
        supports: [
          { Icon: PiBasketDuotone, label: "Grocery and ration kits", art: "package" },
          { Icon: PiBowlFoodDuotone, label: "Regular meals", art: "bowl-with-spoon" },
          { Icon: PiCarrotDuotone, label: "Nutrition for children", art: "glass-of-milk" },
        ],
      },
      5000: {
        title: "Help strengthen food support for vulnerable families.",
        body: "Your contribution can help NGO partners reach more families and plan food support with fewer gaps between one delivery and the next.",
        supports: [
          { Icon: PiBasketDuotone, label: "Family ration kits", art: "sheaf-of-rice" },
          { Icon: PiCookingPotDuotone, label: "Community kitchens", art: "pot-of-food" },
          { Icon: PiCarrotDuotone, label: "Child nutrition programmes", art: "baby-bottle" },
        ],
      },
    },
    whoBenefits: "Families, children and daily-wage workers served by verified food programmes.",
    whyMonthly: "Hunger is a daily challenge. Recurring support can help food programmes plan more reliably.",
    checkoutLine: "You're helping make the next meal a little more certain.",
    thanks: "You're helping make nourishment more accessible.",
  },

  "elderly-care": {
    headline: "Growing old should never mean growing alone.",
    message: "Every elder deserves care, companionship and the dignity of being valued. Your monthly support can help make their everyday lives more comfortable and secure.",
    journeyName: "Everyday care",
    journey: [
      { Icon: PiBowlFoodDuotone, label: "A nourishing meal" },
      { Icon: PiHandHeartDuotone, label: "Personal care" },
      { Icon: PiChatsCircleDuotone, label: "Companionship" },
    ],
    amounts: {
      1000: {
        title: "Help make everyday essentials easier to reach for an elder.",
        body: "Your support can help with nutritious meals, personal care supplies and essential medicines for senior citizens.",
        supports: [
          { Icon: PiBowlFoodDuotone, label: "Nutritious meals", art: "curry-rice" },
          { Icon: PiBathtubDuotone, label: "Personal care supplies", art: "soap" },
          { Icon: PiPillDuotone, label: "Essential medicines", art: "pill" },
        ],
      },
      3000: {
        title: "Help support the everyday care and comfort of senior citizens.",
        body: "Care for an elder happens every day: a warm meal, the right medicine, someone checking in. Steady support helps NGOs keep that routine going.",
        supports: [
          { Icon: PiHeartbeatDuotone, label: "Healthcare assistance", art: "stethoscope" },
          { Icon: PiBowlFoodDuotone, label: "Daily meals", art: "bowl-with-spoon" },
          { Icon: PiHandHeartDuotone, label: "Personal care", art: "lotion-bottle" },
        ],
      },
      5000: {
        title: "Help create more room for dignified, supported ageing.",
        body: "Your contribution can help NGO partners provide safe accommodation, regular health support and time together, the things that make a place feel like home.",
        supports: [
          { Icon: PiHouseLineDuotone, label: "Safe accommodation", art: "house-with-garden" },
          { Icon: PiHeartbeatDuotone, label: "Regular health support", art: "beating-heart" },
          { Icon: PiUsersThreeDuotone, label: "Companionship and activities", art: "handshake" },
        ],
      },
    },
    whoBenefits: "Senior citizens in old-age homes and community care programmes run by verified NGOs.",
    whyMonthly: "Care is needed every day, not just occasionally.",
    checkoutLine: "Your kindness can help make everyday care more accessible.",
    thanks: "Your support is a reminder that everyone deserves care and companionship.",
  },

  "disability-support": {
    headline: "Ability deserves opportunity.",
    message: "Everyone deserves the freedom to learn, participate and live with dignity. Your support can help remove barriers and create more inclusive opportunities.",
    journeyName: "Fewer barriers",
    journey: [
      { Icon: PiDoorOpenDuotone, label: "Access" },
      { Icon: PiUsersThreeDuotone, label: "Participation" },
      { Icon: PiFootprintsDuotone, label: "Independence" },
    ],
    amounts: {
      1000: {
        title: "Help make essential accessibility support more reachable.",
        body: "Your support can help NGO partners provide assistive devices and therapy that make everyday life easier to move through.",
        supports: [
          { Icon: PiWheelchairDuotone, label: "Assistive devices", art: "ear-with-hearing-aid" },
          { Icon: PiHandDuotone, label: "Therapy sessions", art: "flexed-biceps" },
          { Icon: PiBookOpenTextDuotone, label: "Accessible learning materials", art: "books" },
        ],
      },
      3000: {
        title: "Help support rehabilitation, learning or assistive care.",
        body: "Progress in therapy and learning builds through regular sessions. Steady support helps programmes plan them instead of stopping and starting.",
        supports: [
          { Icon: PiHandDuotone, label: "Rehabilitation and therapy", art: "flexed-biceps" },
          { Icon: PiGraduationCapDuotone, label: "Special education", art: "graduation-cap" },
          { Icon: PiWheelchairDuotone, label: "Mobility aids", art: "manual-wheelchair" },
        ],
      },
      5000: {
        title: "Help create more opportunities for independence and participation.",
        body: "Your contribution can help remove barriers through mobility aids, skills training and more accessible spaces.",
        supports: [
          { Icon: PiWheelchairDuotone, label: "Mobility aids", art: "manual-wheelchair" },
          { Icon: PiBriefcaseDuotone, label: "Skills and livelihood training", art: "toolbox" },
          { Icon: PiDoorOpenDuotone, label: "Accessibility improvements", art: "door" },
        ],
      },
    },
    whoBenefits: "Children and adults with disabilities in programmes run by verified NGOs.",
    whyMonthly: "Access and rehabilitation often need continued support, not a single visit.",
    checkoutLine: "You're helping create a world with fewer barriers.",
    thanks: "You're helping create a world with fewer barriers.",
  },

  "child-protection": {
    headline: "Every child deserves to feel safe, loved and protected.",
    message: "Every childhood should have room for safety, care and possibility. Your monthly support can help provide children with the essentials and stability they deserve.",
    journeyName: "A safer tomorrow",
    journey: [
      { Icon: PiShieldCheckDuotone, label: "Safety" },
      { Icon: PiHandshakeDuotone, label: "Care" },
      { Icon: PiPlantDuotone, label: "Opportunity" },
    ],
    amounts: {
      1000: {
        title: "Help support a child's everyday essentials.",
        body: "Your support can help children's homes provide nutritious food, clothing and the small daily things a child needs.",
        supports: [
          { Icon: PiCarrotDuotone, label: "Nutritious food", art: "red-apple" },
          { Icon: PiTShirtDuotone, label: "Clothing", art: "t-shirt" },
          { Icon: PiPackageDuotone, label: "Everyday essentials", art: "toothbrush" },
        ],
      },
      3000: {
        title: "Help provide more consistent care and support.",
        body: "Children feel safe when care is steady. Monthly support helps homes plan meals, schooling and health check-ups ahead of time.",
        supports: [
          { Icon: PiBookOpenTextDuotone, label: "Schooling", art: "backpack" },
          { Icon: PiHeartbeatDuotone, label: "Healthcare", art: "stethoscope" },
          { Icon: PiBowlFoodDuotone, label: "Regular meals", art: "bowl-with-spoon" },
        ],
      },
      5000: {
        title: "Help strengthen the support that gives children a safer place to grow.",
        body: "Your contribution can help NGO partners provide safe accommodation, counselling and education, the foundations of a stable childhood.",
        supports: [
          { Icon: PiHouseLineDuotone, label: "Safe accommodation", art: "house-with-garden" },
          { Icon: PiChatsCircleDuotone, label: "Counselling and emotional support", art: "teddy-bear" },
          { Icon: PiGraduationCapDuotone, label: "Education", art: "books" },
        ],
      },
    },
    whoBenefits: "Children in registered children's homes and protection programmes run by verified NGOs.",
    whyMonthly: "Safety, education and care need consistent support.",
    checkoutLine: "Your pledge is helping make childhood safer.",
    thanks: "Your support can help make childhood safer.",
  },

  homelessness: {
    headline: "Everyone deserves a place to begin again.",
    message: "A safe place, essential supplies and consistent support can make difficult days a little more manageable. Your monthly contribution can help people access basic necessities with dignity.",
    journeyName: "Towards stability",
    journey: [
      { Icon: PiPackageDuotone, label: "Basic necessities" },
      { Icon: PiTentDuotone, label: "Shelter and support" },
      { Icon: PiPlantDuotone, label: "A chance to rebuild" },
    ],
    amounts: {
      1000: {
        title: "Help make essential daily necessities more accessible.",
        body: "Your support can help provide ration kits, hygiene supplies and clothing to people without a stable home.",
        supports: [
          { Icon: PiBasketDuotone, label: "Ration kits", art: "sheaf-of-rice" },
          { Icon: PiDropDuotone, label: "Hygiene supplies", art: "soap" },
          { Icon: PiTShirtDuotone, label: "Clothing", art: "t-shirt" },
        ],
      },
      3000: {
        title: "Help support more consistent basic-needs assistance.",
        body: "A blanket in winter, a meal, a safe place to sleep. Steady support helps outreach teams keep showing up, not just once.",
        supports: [
          { Icon: PiBedDuotone, label: "Blankets and warm clothing", art: "scarf" },
          { Icon: PiTentDuotone, label: "Temporary shelter support", art: "tent" },
          { Icon: PiBasketDuotone, label: "Regular ration support", art: "bread" },
        ],
      },
      5000: {
        title: "Help strengthen the support available to people rebuilding their lives.",
        body: "Your contribution can help NGO partners pair basic needs with shelter and livelihood help, a real first step towards stability.",
        supports: [
          { Icon: PiTentDuotone, label: "Shelter support", art: "hut" },
          { Icon: PiBriefcaseDuotone, label: "Rehabilitation and livelihood help", art: "toolbox" },
          { Icon: PiPackageDuotone, label: "Essential supplies", art: "package" },
        ],
      },
    },
    whoBenefits: "People without stable housing and families in poverty, reached by verified NGO outreach.",
    whyMonthly: "Rebuilding stability takes more than a single day.",
    checkoutLine: "You're helping make a fresh start more possible.",
    thanks: "You're helping make a fresh start more possible.",
  },

  "animal-welfare": {
    headline: "They can't ask for help. We can choose to care.",
    message: "Every rescued animal deserves safety, nourishment and compassionate care. Your monthly support can help rescuers continue providing food, treatment and shelter.",
    journeyName: "Rescue to recovery",
    journey: [
      { Icon: PiAmbulanceDuotone, label: "Rescue" },
      { Icon: PiSyringeDuotone, label: "Treatment" },
      { Icon: PiPawPrintDuotone, label: "Rehabilitation" },
    ],
    amounts: {
      1000: {
        title: "Help support essential food and care for rescued animals.",
        body: "Your support can help shelters and rescuers with food, basic medicines and everyday care.",
        supports: [
          { Icon: PiBoneDuotone, label: "Animal food", art: "bone" },
          { Icon: PiPillDuotone, label: "Basic medicines", art: "pill" },
          { Icon: PiHouseLineDuotone, label: "Shelter upkeep", art: "house" },
        ],
      },
      3000: {
        title: "Help strengthen ongoing animal healthcare and welfare.",
        body: "Vaccination drives and vet visits work best on a schedule. Steady support helps rescuers plan them.",
        supports: [
          { Icon: PiSyringeDuotone, label: "Vaccinations", art: "syringe" },
          { Icon: PiStethoscopeDuotone, label: "Veterinary consultations", art: "stethoscope" },
          { Icon: PiBoneDuotone, label: "Regular feeding", art: "meat-on-bone" },
        ],
      },
      5000: {
        title: "Help support fuller rescue and rehabilitation work.",
        body: "Your contribution can help NGO partners rescue injured animals, run sterilisation programmes and care for them until they recover.",
        supports: [
          { Icon: PiAmbulanceDuotone, label: "Rescue and transport", art: "ambulance" },
          { Icon: PiHeartbeatDuotone, label: "Sterilisation programmes", art: "adhesive-bandage" },
          { Icon: PiHouseLineDuotone, label: "Rehabilitation and shelter", art: "dog" },
        ],
      },
    },
    whoBenefits: "Stray and rescued animals cared for by verified shelters and rescue groups.",
    whyMonthly: "Rescue is only the beginning. Animals may need continued food, treatment and shelter.",
    checkoutLine: "You're helping keep rescue and care efforts going.",
    thanks: "Your kindness can help keep compassionate care going.",
  },
};

export const STORIES: Record<CauseSlug, CauseStory> = Object.fromEntries(
  CAUSES.map((c) => [c.slug, { slug: c.slug, ...S[c.slug] }]),
) as Record<CauseSlug, CauseStory>;

export const storyFor = (slug: CauseSlug): CauseStory => STORIES[slug];

/** How many verified units an amount covers, or null when there is no verified figure or it covers less than one. */
export function verifiedUnits(slug: CauseSlug, amount: number | null): { figure: VerifiedImpact; units: number } | null {
  const figure = verifiedFor(slug);
  if (!figure || !amount || figure.unitCost <= 0) return null;
  const units = Math.floor(amount / figure.unitCost);
  return units >= 1 ? { figure, units } : null;
}
