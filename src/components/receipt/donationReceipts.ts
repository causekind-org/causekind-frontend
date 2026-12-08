import type { ReceiptBlock } from "./ReceiptPrinter";

/** "8 Dec 2026" and "14:05" in India time. */
function stamp(iso?: string | null) {
  const d = iso ? new Date(iso) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return {
    date: safe.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).toUpperCase(),
    time: safe.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }),
  };
}

/** Digits only, padded, for the barcode line. */
function digits(seed: string, len = 9) {
  const d = seed.replace(/\D/g, "");
  if (d.length >= len) return d.slice(-len);
  let n = 0;
  for (const ch of seed) n = (n * 31 + ch.charCodeAt(0)) % 1_000_000_007;
  return (d + String(n)).padStart(len, "0").slice(-len);
}

/** Receipt for a donor whose item hand-over is confirmed by both sides. */
export function itemHandoverReceipt(input: {
  item: string;
  quantity: number | null;
  receiverName: string | null;
  transactionCode: string;
  certificateCode: string | null;
  completedAt?: string | null;
}): { blocks: ReceiptBlock[]; barcode: string } {
  const { date, time } = stamp(input.completedAt);
  const qty = input.quantity ?? 1;
  const blocks: ReceiptBlock[] = [
    { kind: "rows", rows: [
      { label: `HAND-OVER #${input.transactionCode}`, value: time, muted: true },
      { label: date, muted: true },
    ] },
    { kind: "rule" },
    { kind: "rows", rows: [
      { label: `${qty} x ${input.item}`, value: "GIVEN" },
      { label: "Given to", value: input.receiverName ?? "Checked person" },
      { label: "Confirmed with", value: "Code ✓" },
    ] },
    { kind: "rule" },
    { kind: "rows", rows: [
      { label: "Person checked", value: "Yes", muted: true },
      { label: "Both sides confirmed", value: "Yes", muted: true },
      { label: "YOU GAVE", value: `${qty} ITEM${qty === 1 ? "" : "S"}`, strong: true },
    ] },
  ];
  if (input.certificateCode) blocks.push({ kind: "text", text: `Record: ${input.certificateCode}`, center: true });
  return { blocks, barcode: digits(input.certificateCode ?? input.transactionCode) };
}

/** Receipt for money given to a fundraiser or a CauseKind campaign. */
export function moneyDonationReceipt(input: {
  campaign: string;
  amount: number;
  paymentId?: string | null;
  donorName?: string | null;
}): { blocks: ReceiptBlock[]; barcode: string } {
  const { date, time } = stamp();
  const inr = `₹${input.amount.toLocaleString("en-IN")}`;
  const blocks: ReceiptBlock[] = [
    { kind: "rows", rows: [
      { label: input.paymentId ? `PAYMENT ${input.paymentId.slice(-8).toUpperCase()}` : "DONATION", value: time, muted: true },
      { label: date, muted: true },
    ] },
    { kind: "rule" },
    { kind: "text", text: input.campaign, strong: true },
    { kind: "rows", rows: [
      { label: "Donation", value: inr },
    ] },
    { kind: "rule" },
    { kind: "rows", rows: [{ label: "TOTAL GIVEN", value: inr, strong: true }] },
    { kind: "text", text: "Paid to Sahas Charitable Trust. Your tax receipt comes by email.", center: true },
  ];
  return { blocks, barcode: digits(input.paymentId ?? `${input.campaign}${input.amount}`) };
}
