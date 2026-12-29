import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { waLatestIncoming } from "@/lib/api";
import { waPhone } from "./WhatsAppAdminBits";
import { playWhatsAppMessageSound, whatsAppAdminWatching } from "./whatsAppMessageSound";

/**
 * A sound for every new message to our number while the WhatsApp admin is open, also in a background tab
 * (owner, 2026-12-26). Outside the inbox a small message says who wrote.
 */
export function useWhatsAppMessageAlert(inInbox: boolean, onOpen: () => void) {
  const latest = useRef({ inInbox, onOpen });
  useEffect(() => { latest.current = { inInbox, onOpen }; });
  useEffect(() => {
    let known: number | null = null;
    const check = () => {
      waLatestIncoming(known ?? 0).then(({ id, from }) => {
        if (known !== null && id > known) {
          playWhatsAppMessageSound();
          if (!latest.current.inInbox) {
            toast(`New WhatsApp message from ${waPhone(from) || "someone"}`, {
              id: "wa-new-message", duration: 10_000,
              action: { label: "Open", onClick: () => latest.current.onOpen() },
            });
          }
        }
        known = Math.max(known ?? 0, id); // deleting the newest chat must not make an older message "new"
      }).catch(() => {});
    };
    const stopWatching = whatsAppAdminWatching();
    check();
    const t = setInterval(check, 5000);
    return () => { clearInterval(t); stopWatching(); };
  }, []);
}
