/**
 * City centres for the "See needs near you" card. Worked out in the browser
 * only: the visitor's position is never sent to a server or saved.
 * Every slug here must exist in CITY_PAGES (nearestCity.test.ts checks it).
 */
export const CITY_CENTRES: Record<string, readonly [lat: number, lng: number]> = {
  bangalore: [12.9716, 77.5946],
  mumbai: [19.076, 72.8777],
  "vasai-virar": [19.4259, 72.8225],
  pune: [18.5204, 73.8567],
  delhi: [28.6139, 77.209],
  hyderabad: [17.385, 78.4867],
  chennai: [13.0827, 80.2707],
  kolkata: [22.5726, 88.3639],
  lucknow: [26.8467, 80.9462],
};

/** Further from a city centre than this is not "near" it. */
const NEAR_KM = 60;

function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

/** Slug of the closest city page within 60 km, or null when none is. */
export function nearestCitySlug(lat: number, lng: number): string | null {
  let best: { slug: string; km: number } | null = null;
  for (const [slug, [cLat, cLng]] of Object.entries(CITY_CENTRES)) {
    const km = distanceKm(lat, lng, cLat, cLng);
    if (km <= NEAR_KM && (!best || km < best.km)) best = { slug, km };
  }
  return best?.slug ?? null;
}
