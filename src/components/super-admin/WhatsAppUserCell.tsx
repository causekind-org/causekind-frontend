import { Check } from "lucide-react";
import { serverDate } from "@/lib/serverTime";
import type { SaUserSummary, SaWhatsAppInfo } from "@/lib/api";
import type { SaTheme } from "@/components/super-admin/saTheme";

const OTP = { ENTERED: "Number verified", RECEIVED: "OTP received", SENT: "OTP sent", FAILED: "OTP not delivered" };

/** The latest thing that happened on WhatsApp, in a few words; null when nothing has. */
function latest(w: SaWhatsAppInfo): string | null {
  if (w.numberChanged) return "Number changed, not verified";
  if (w.step) return w.step;
  if (w.accountMade) return w.accountMade === "DONEE" ? "Registered as donee" : "Registered as donor";
  if (w.usesWhatsApp) return "Messaged us";
  if (w.numberVerified) return "Number verified";
  return w.otp ? OTP[w.otp] : null;
}

/** Users table, WhatsApp column: one short status, the tick for a verified number, and their last message. */
export function WhatsAppUserCell({ user, t }: { user: SaUserSummary; t: SaTheme }) {
  const w = user.whatsappInfo;
  const text = w ? latest(w) : null;
  if (!w || !text) return <span className={`text-xs ${t.dim}`}>—</span>;
  return (
    <div className="whitespace-nowrap">
      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${t.heading}`}>
        {w.numberVerified && <Check role="img" aria-label="Number verified" className="size-3.5 text-emerald-600" />}
        {text}
      </span>
      {w.lastMessageAt && (
        <div className={`text-[11px] ${t.dim}`}>
          {serverDate(w.lastMessageAt).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
          })}
        </div>
      )}
    </div>
  );
}
