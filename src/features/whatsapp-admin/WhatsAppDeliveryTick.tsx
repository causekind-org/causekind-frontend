import { Check, CheckCheck, X } from "lucide-react";

/** Meta's error codes in plain words (the common ones). */
const REASONS: Record<string, string> = {
  "131042": "payment problem on the WhatsApp account",
  "131026": "this phone cannot receive it",
  "131047": "more than 24 hours since their last message",
  "131049": "Meta limited marketing messages to this person",
};

/** "Meta code 131026" in a campaign's list → the reason in words, with the code kept for looking it up. */
export const whatsAppErrorInWords = (error: string | null) =>
  error?.replace(/^Meta code (\d+)$/, (all, code: string) => (REASONS[code] ? `${REASONS[code][0].toUpperCase()}${REASONS[code].slice(1)} (${code})` : all)) ?? null;

/** One tick: sent, not on their phone yet. Two: delivered (blue once read). Cross: not delivered. */
export function WhatsAppDeliveryTick({ status, withReason = false }: { status?: string | null; withReason?: boolean }) {
  if (!status) return null;
  if (status.startsWith("failed")) {
    const code = status.split(":")[1];
    const why = `Not delivered${code ? `: ${REASONS[code] ?? "Meta error"} (${code})` : ""}`;
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-red-600" title={why}>
        <X className="size-3.5" aria-label={why} />
        {withReason && <span className="text-[11px] font-medium">{why}</span>}
      </span>
    );
  }
  const title = status === "read" ? "Read" : status === "delivered" ? "Delivered" : "Sent, not delivered yet";
  const Icon = status === "sent" ? Check : CheckCheck;
  return (
    <span className="inline-flex shrink-0" title={title}>
      <Icon className={`size-3.5 ${status === "read" ? "text-[#53bdeb]" : "text-slate-500"}`} aria-label={title} />
    </span>
  );
}
