/**
 * The account's city as saved text. The website saves "Virar, MH, IN"; WhatsApp saves only "Virar".
 * The country is never guessed from the browser: an English (US) Chrome turned "Virar" into "US".
 */

export type LocationForm = {
  countryIso: string; stateIso: string; cityValue: string; cityFreeText: string; forceFreeTextCity: boolean;
};

/** The form values for a saved city. A city without a known state goes in the free-text box. */
export function locationFromSaved(saved: string | null | undefined): LocationForm {
  const parts = (saved ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  let countryIso = "IN";
  let stateIso = "";
  if (parts.length > 1 && /^[A-Z]{2}$/.test(parts[parts.length - 1])) {
    countryIso = parts.pop()!;
    if (parts.length > 1 && /^[A-Z0-9]{1,3}$/.test(parts[parts.length - 1])) stateIso = parts.pop()!;
  } else if (parts[0] === "US" || parts[0] === "IN" || parts[0] === "GB") {
    countryIso = parts[0]; // left by the old bug: a country and no city
    parts.length = 0;
  }
  const city = parts.join(", ");
  return stateIso
    ? { countryIso, stateIso, cityValue: city, cityFreeText: "", forceFreeTextCity: false }
    : { countryIso, stateIso, cityValue: "", cityFreeText: city, forceFreeTextCity: city !== "" };
}

/** "Virar, MH, IN", or null when no city is chosen: a country alone is never saved. */
export function cityText(city: string, stateIso: string, countryIso: string): string | null {
  const name = city.trim();
  return name ? [name, stateIso, countryIso].filter(Boolean).join(", ") : null;
}

/** Did the person touch the location since the form opened? */
export function locationChanged(now: LocationForm, before: LocationForm): boolean {
  return (["countryIso", "stateIso", "cityValue", "cityFreeText", "forceFreeTextCity"] as const).some((k) => now[k] !== before[k]);
}
