import { describe, expect, it } from "vitest";
import { CITY_PAGES } from "./cityPages";
import { CITY_CENTRES, nearestCitySlug } from "./nearestCity";

describe("nearestCitySlug", () => {
  it("has a centre for every city page and nothing extra", () => {
    expect(Object.keys(CITY_CENTRES).sort()).toEqual(CITY_PAGES.map((c) => c.slug).sort());
  });
  it("picks the closest city", () => {
    expect(nearestCitySlug(19.418, 72.8194)).toBe("vasai-virar"); // Nalasopara
    expect(nearestCitySlug(19.1136, 72.8697)).toBe("mumbai"); // Andheri
    expect(nearestCitySlug(28.5708, 77.3261)).toBe("delhi"); // Noida
  });
  it("returns null far from every city", () => {
    expect(nearestCitySlug(26.9124, 75.7873)).toBeNull(); // Jaipur
  });
});
