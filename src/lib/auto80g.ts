/**
 * Donations of ₹2,000 or more always get an 80G tax receipt, so PAN and address
 * are required for them (owner, 2026-12-01). Below this the donor's own 80G tick
 * decides. The amount is the donation only, never the support to CauseKind.
 * Keep in step with DonationService.AUTO_80G_FROM on the backend.
 */
export const AUTO_80G_FROM = 2000;

export function isAuto80g(amount: number | null | undefined): boolean {
  return typeof amount === "number" && Number.isFinite(amount) && amount >= AUTO_80G_FROM;
}

/** Shown under a locked 80G tick. */
export const AUTO_80G_NOTE = "Donations of ₹2,000 or more always get an 80G tax receipt, so we need your PAN and address.";
