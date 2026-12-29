import type { CauseSlug } from "./causes";

/**
 * Real photos from Sahas Charitable Trust and CauseKind work, from the public image folder.
 * A cause without any has none here, and the page leaves the section out rather than borrow a picture.
 */
export type FieldPhoto = { src: string; alt: string; caption: string };

const V = "/images/volunter";
const S = "/images/sahas/stray-animals";

// The photo of volunteers serving rice is the Food cause's own picture (causes.ts), so it is not repeated here.
const MEAL: FieldPhoto = { src: `${V}/food-meal-distribution/children-with-meal.webp`, alt: "Two young girls holding the food they were given", caption: "Something to eat, in hand" };
const RATION: FieldPhoto = { src: `${V}/ration-kit-distribution/volunteer-handing-ration-kit.webp`, alt: "A volunteer handing a ration kit to a woman at her door", caption: "A ration kit, at the door" };
const BOOKS: FieldPhoto = { src: `${V}/stationery-distribution/children-with-new-books.webp`, alt: "A group of children holding their new books", caption: "New books, new school year" };
const STATIONERY: FieldPhoto = { src: `${V}/stationery-distribution/volunteers-handing-stationery.webp`, alt: "Volunteers handing stationery to a line of children", caption: "Stationery day" };
const FEEDING: FieldPhoto = { src: `${S}/stray-animal-1.webp`, alt: "A volunteer feeding a group of street dogs", caption: "Feeding street dogs" };
const CALF: FieldPhoto = { src: `${S}/stray-animal-5.webp`, alt: "A volunteer holding a calf in his arms", caption: "Holding a young calf" };
const COWS: FieldPhoto = { src: `${S}/stray-animal-4.webp`, alt: "A volunteer feeding cows at a shelter", caption: "Feeding time at the shelter" };
const EYES: FieldPhoto = { src: `${V}/medical-health-camps/eye-test-senior-citizen.webp`, alt: "An older man having his eyes tested at a health camp", caption: "An eye test at a health camp" };
const BLANKET: FieldPhoto = { src: `${V}/blanket-distribution/elderly-woman-blanket.webp`, alt: "An older woman holding a new blanket outside her home", caption: "A blanket for the cold" };

export const FIELD_PHOTOS: Partial<Record<CauseSlug, FieldPhoto[]>> = {
  "animal-welfare": [CALF, FEEDING, COWS],
  "child-education": [BOOKS, STATIONERY],
  "food-hunger": [MEAL, RATION],
  healthcare: [EYES],
  "elderly-care": [EYES, BLANKET],
  homelessness: [BLANKET, RATION],
};

/** The strip on the main pledge page. */
export const FIELD_STRIP: FieldPhoto[] = [MEAL, BOOKS, CALF, RATION, EYES, FEEDING, STATIONERY, BLANKET];
