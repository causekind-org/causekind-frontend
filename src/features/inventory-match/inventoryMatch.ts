import type { InventoryMatch } from "@/lib/api";

/** The donee has something to do: answer, give an address, or add the photo. */
const NEEDS_DONEE = new Set(["ASSIGNED", "AWAITING_ADDRESS", "SHIPPED", "AWAITING_PHOTO"]);
const CLOSED = new Set(["DECLINED", "CANCELLED"]);

export const needsDonee = (m: InventoryMatch) => NEEDS_DONEE.has(m.status);
export const isReceived = (m: InventoryMatch) => m.status === "DELIVERED";
export const isClosed = (m: InventoryMatch) => CLOSED.has(m.status);
export const isLive = (m: InventoryMatch) => !isReceived(m) && !isClosed(m);

/** Steps on the progress line: Found, Address, On the way, Received. The current one, 0 to 3; 4 when all are done. */
export function currentStep(m: InventoryMatch): number {
  switch (m.status) {
    case "ASSIGNED": return 0;
    case "AWAITING_ADDRESS": return 1;
    case "DELIVERED": return 4;
    default: return 2;
  }
}

export type AddressForm = { name: string; phone: string; street: string; city: string; pincode: string };
export type AddressErrors = Partial<Record<keyof AddressForm, true>>;

const digits = (phone: string) => phone.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, "");

export function addressErrors(f: AddressForm): AddressErrors {
  const e: AddressErrors = {};
  if (f.name.trim().length < 2) e.name = true;
  if (!/^[6-9]\d{9}$/.test(digits(f.phone))) e.phone = true;
  if (f.street.trim().length < 8) e.street = true;
  if (f.city.trim().length < 2) e.city = true;
  if (!/^[1-9]\d{5}$/.test(f.pincode.trim())) e.pincode = true;
  return e;
}

export function toAddressBody(f: AddressForm) {
  return {
    name: f.name.trim(),
    phone: digits(f.phone),
    address: `${f.street.trim()}, ${f.city.trim()} - ${f.pincode.trim()}`,
  };
}

/** The saved text is "name, phone, address" on lines; read back so a correction starts from what was sent. */
export function fromSavedAddress(saved: string | null): AddressForm | null {
  if (!saved) return null;
  const [name = "", phone = "", ...rest] = saved.split("\n");
  const address = rest.join("\n");
  const parts = /^([\s\S]*), ([^,]*) - (\d{6})$/.exec(address);
  return parts
    ? { name, phone, street: parts[1], city: parts[2], pincode: parts[3] }
    : { name, phone, street: address, city: "", pincode: "" };
}
