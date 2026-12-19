import { describe, expect, it } from "vitest";
import { CITY_PAGES, cityBySlug, isInCity } from "@/lib/cityPages";

describe("cityPages", () => {
  it("keeps every title within 48 characters (60 with ' | CauseKind')", () => {
    for (const c of CITY_PAGES) expect(c.seoTitle.length, c.slug).toBeLessThanOrEqual(48);
  });

  it("keeps every description within 160 characters", () => {
    for (const c of CITY_PAGES) expect(c.seoDescription.length, c.slug).toBeLessThanOrEqual(160);
  });

  it("never claims a pickup service", () => {
    for (const c of CITY_PAGES) {
      const text = [c.seoTitle, c.seoDescription, c.tagline, ...c.intro].join(" ").toLowerCase();
      expect(text.replace(/no pickup service/g, ""), c.slug).not.toMatch(/pick ?up/);
    }
  });

  it("matches a request's city by its aliases only", () => {
    const blr = cityBySlug("bangalore")!;
    expect(isInCity(blr, "Bengaluru, KA, IN")).toBe(true);
    expect(isInCity(blr, "Koramangala, Bangalore")).toBe(true);
    expect(isInCity(blr, "Fatehpur, UP, IN")).toBe(false);
    const pune = cityBySlug("pune")!;
    expect(isInCity(pune, "Pimpri-Chinchwad, MH")).toBe(true);
    expect(isInCity(pune, "Punes")).toBe(false);
    expect(isInCity(cityBySlug("mumbai")!, "Vasai Road, Virar")).toBe(true);
    const vasaiVirar = cityBySlug("vasai-virar")!;
    for (const town of ["Vasai", "Virar West", "Nalasopara, MH", "Vasai-Virar"]) {
      expect(isInCity(vasaiVirar, town), town).toBe(true);
      expect(isInCity(cityBySlug("mumbai")!, town), town).toBe(true);
    }
    expect(isInCity(vasaiVirar, "Andheri, Mumbai")).toBe(false);
    expect(isInCity(cityBySlug("lucknow")!, "Barabanki, UP, IN")).toBe(true);
    expect(isInCity(cityBySlug("kolkata")!, "Hooghly, WB, IN")).toBe(true);
    expect(isInCity(cityBySlug("delhi")!, "Sector 62, Noida")).toBe(true);
    expect(isInCity(cityBySlug("kolkata")!, "Fatehpur, UP, IN")).toBe(false);
  });

  it("never reuses an intro paragraph across cities", () => {
    const paras = CITY_PAGES.flatMap((c) => c.intro);
    expect(new Set(paras).size).toBe(paras.length);
  });
});
