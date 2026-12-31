import { describe, expect, it } from "vitest";
import { cityText, locationChanged, locationFromSaved } from "./savedCity";

describe("saved city", () => {
  it("keeps a city saved by WhatsApp and does not guess the country from the browser", () => {
    expect(locationFromSaved("Virar")).toEqual({ countryIso: "IN", stateIso: "", cityValue: "", cityFreeText: "Virar", forceFreeTextCity: true });
  });

  it("reads the website's own format", () => {
    expect(locationFromSaved("Virar, MH, IN")).toEqual({ countryIso: "IN", stateIso: "MH", cityValue: "Virar", cityFreeText: "", forceFreeTextCity: false });
    expect(locationFromSaved("Singapore, SG")).toMatchObject({ countryIso: "SG", stateIso: "", cityFreeText: "Singapore" });
    expect(locationFromSaved("Pune, Maharashtra")).toMatchObject({ countryIso: "IN", cityFreeText: "Pune, Maharashtra" });
  });

  it("asks for the city again where only a country was saved", () => {
    expect(locationFromSaved("US")).toMatchObject({ countryIso: "US", cityValue: "", cityFreeText: "", forceFreeTextCity: false });
    expect(locationFromSaved(null)).toMatchObject({ countryIso: "IN", cityFreeText: "" });
  });

  it("never makes a country alone", () => {
    expect(cityText(" ", "", "US")).toBeNull();
    expect(cityText("", "MH", "IN")).toBeNull();
    expect(cityText("Virar", "MH", "IN")).toBe("Virar, MH, IN");
  });

  it("sees whether the location was touched", () => {
    const saved = locationFromSaved("Virar");
    expect(locationChanged({ ...saved }, saved)).toBe(false);
    expect(locationChanged({ ...saved, cityFreeText: "Vasai" }, saved)).toBe(true);
  });
});
