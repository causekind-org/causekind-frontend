export type ChristmasThemeOverride = "on" | "off" | undefined;

/**
 * The Christmas look of the guest home page (2026).
 *
 * <p>It runs from 1 December 2026 00:00 to the end of 1 January 2027 (IST), whatever the
 * visitor's own timezone, and switches itself off with no deploy. IST is UTC+5:30, so
 * midnight IST is 18:30Z the day before.
 *
 * <p>Set NEXT_PUBLIC_CHRISTMAS_THEME to `on` / `off` to force it. Nothing keeps it on after
 * the window has ended. Signed-in donors, donees and NGOs never see it: the styles only apply
 * while <html> has no data-ck-role-theme (see christmasHome.css).
 */
export const CHRISTMAS_THEME = {
  override: process.env.NEXT_PUBLIC_CHRISTMAS_THEME as ChristmasThemeOverride,
  startsAt: new Date("2026-11-30T18:30:00.000Z"), // 1 Dec 2026 00:00 IST
  endsAt: new Date("2027-01-01T18:30:00.000Z"), // 2 Jan 2027 00:00 IST (exclusive)
} as const;

export function isChristmasThemeActive(now = new Date(), override = CHRISTMAS_THEME.override): boolean {
  if (now.getTime() >= CHRISTMAS_THEME.endsAt.getTime()) return false;
  if (override === "on") return true;
  if (override === "off") return false;
  return now.getTime() >= CHRISTMAS_THEME.startsAt.getTime();
}
