import { UiText } from "./UiText";

/**
 * "You will receive updates on WhatsApp", ticked unless the person unticks it (owner, 2026-12-28).
 * On the register page for everyone, and on the last donation step for guests only: a signed-in
 * donor already chose at signup. The backend saves the choice (WhatsAppEventNotifier).
 */
export function WhatsAppUpdatesTick({ checked, onChange, className, inputClassName }: {
  checked: boolean; onChange: (checked: boolean) => void; className: string; inputClassName: string;
}) {
  return (
    <label className={className}>
      <input id="whatsappUpdates" type="checkbox" className={inputClassName} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span><UiText>You will receive updates on WhatsApp.</UiText></span>
    </label>
  );
}
