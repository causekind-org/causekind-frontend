import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import { IN_KIND_CATEGORIES } from "./inKindCategories";

/**
 * Category pages read their guide copy from messages/en.json -> categoryGuide
 * so it can be translated; inKindCategories.ts is the fallback. The two must
 * say the same thing in English, or English readers and other languages drift.
 * Edited a category's text? Update the matching categoryGuide entry too.
 */
describe("categoryGuide catalogue", () => {
  const guide = (en as { categoryGuide: Record<string, Record<string, unknown>> }).categoryGuide;

  it("has an entry for every category and nothing extra", () => {
    expect(Object.keys(guide).sort()).toEqual(IN_KIND_CATEGORIES.map((c) => c.slug).sort());
  });

  it.each(IN_KIND_CATEGORIES.map((c) => [c.slug, c] as const))("%s matches inKindCategories", (slug, c) => {
    const expected: Record<string, unknown> = {
      tagline: c.tagline,
      intro: c.intro,
      goodToDonate: c.goodToDonate,
      avoid: c.avoid,
      preparation: c.preparation,
    };
    if (c.guideCard) expected.guideCard = c.guideCard;
    if (c.h1) expected.h1 = c.h1;
    expect(guide[slug]).toEqual(expected);
  });
});
