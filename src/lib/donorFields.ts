export const donorLimits = { name: 150, email: 254, phone: 20, pan: 10, address: 300 } as const;

export const validDonorEmail = (value: string) =>
  value.length <= donorLimits.email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.split("@")[0].length <= 64;

/** Keeps the 10 national digits of a typed or autofilled number ("+91 98765 43210"). */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const national = digits.length > 10 ? digits.replace(/^(91|0)/, "") : digits;
  return national.slice(0, 10);
}

/** The phone box while typing: 10 digits, or "+" and a country code for a donor abroad. */
export function donorPhone(value: string) {
  if (!value.trimStart().startsWith("+")) return normalizePhone(value);
  const digits = value.replace(/\D/g, "");
  return "+" + digits.slice(0, digits.startsWith("91") ? 12 : 15);
}

/** An Indian mobile, or a foreign number with its country code. The backend's DonorPhones has the same rule. */
export const validDonorPhone = (value: string) =>
  /^(\+91)?[6-9]\d{9}$/.test(value) || /^\+(?!0|91)\d{8,15}$/.test(value);

export const donorPan = (value: string) =>
  value.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, donorLimits.pan);

