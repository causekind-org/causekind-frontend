import { Check, CheckCheck, X } from "lucide-react";
import { whatsAppCodeMeaning } from "./whatsAppErrors";

/** One tick: sent, not on their phone yet. Two: delivered (blue once read). Cross: not delivered. */
export function WhatsAppDeliveryTick({ status, withReason = false }: { status?: string | null; withReason?: boolean }) {
  if (!status) return null;
  if (status.startsWith("failed")) {
    const code = status.split(":")[1];
    const why = code ? `Not delivered. ${code}: ${whatsAppCodeMeaning(code)}` : "Not delivered";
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
