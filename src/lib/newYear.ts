export type NewYearOverride = "on" | "off" | undefined;

/**
 * The short New Year 2027 fireworks on the home page.
 *
 * <p>They run from 31 December 2026 00:00 to the end of 3 January 2027 (IST), whatever the
 * visitor's own timezone, and switch themselves off with no deploy. IST is UTC+5:30, so
 * midnight IST is 18:30Z the day before.
 *
 * <p>Set NEXT_PUBLIC_NEW_YEAR to `on` / `off` to force it. Nothing keeps it on after the
 * window has ended.
 */
export const NEW_YEAR = {
  override: process.env.NEXT_PUBLIC_NEW_YEAR as NewYearOverride,
  startsAt: new Date("2026-12-30T18:30:00.000Z"), // 31 Dec 2026 00:00 IST
  endsAt: new Date("2027-01-03T18:30:00.000Z"), // 4 Jan 2027 00:00 IST (exclusive)
} as const;

export function isNewYearActive(now = new Date(), override = NEW_YEAR.override): boolean {
  if (now.getTime() >= NEW_YEAR.endsAt.getTime()) return false;
  if (override === "on") return true;
  if (override === "off") return false;
  return now.getTime() >= NEW_YEAR.startsAt.getTime();
}
