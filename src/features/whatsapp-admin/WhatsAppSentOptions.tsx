import { ExternalLink, FileText, List, Reply } from "lucide-react";
import type { WhatsAppChatOptions } from "@/lib/api";

const row = "flex items-center justify-center gap-1.5 px-2 py-1.5 text-center text-[13px] font-semibold text-[#b8325f]";

/** The buttons or list under a message we sent, as the person sees them. Only to look at: staff cannot tap for them. */
export function WhatsAppSentOptions({ options: o }: { options: WhatsAppChatOptions }) {
  const list = o.options ?? [];
  if (o.kind === "buttons") {
    return (
      <ul aria-label="Buttons the person sees" className="mt-1.5 divide-y divide-[#f3c3d4] border-t border-[#f3c3d4]">
        {list.map((b, i) => <li key={i} className={row}><Reply className="size-3.5 shrink-0" aria-hidden />{b.title}</li>)}
      </ul>
    );
  }
  if (o.kind === "list") {
    return (
      <div className="mt-1.5 border-t border-[#f3c3d4]">
        <p className={row}><List className="size-3.5 shrink-0" aria-hidden />{o.label}</p>
        <ul aria-label="List the person can choose from" className="divide-y divide-[#f8d7e3] rounded-lg bg-[#ffffff] px-2.5">
          {list.map((b, i) => (
            <li key={i} className="py-1.5">
              <span className="block text-[13px] font-medium">{b.title}</span>
              {b.description && <span className="block text-[12px] text-[#6b5a62]">{b.description}</span>}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="mt-1.5 border-t border-[#f3c3d4]">
      <p className={row}>
        {o.kind === "form" ? <FileText className="size-3.5 shrink-0" aria-hidden /> : <ExternalLink className="size-3.5 shrink-0" aria-hidden />}
        {o.label}{o.kind === "form" && " (form)"}
      </p>
    </div>
  );
}
