export const donorLimits = { name: 150, email: 254, phone: 16, pan: 10, address: 300 } as const;

export const validDonorEmail = (value: string) =>
  value.length <= donorLimits.email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.split("@")[0].length <= 64;

export function donorPhone(value: string) {
  const prefix = value.trimStart().startsWith("+") ? "+" : "";
  const digits = value.replace(/\D/g, "");
  return prefix + digits.slice(0, prefix && digits.startsWith("91") ? 12 : 15);
}

export const validDonorPhone = (value: string) =>
  value.startsWith("+91") ? /^\+91\d{10}$/.test(value) : /^\+?\d{7,15}$/.test(value);

export const donorPan = (value: string) =>
  value.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, donorLimits.pan);

