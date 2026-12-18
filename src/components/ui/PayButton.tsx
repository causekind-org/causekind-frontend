import { Loader2, LockKeyhole } from "lucide-react";
import { UiText } from "@/components/UiText";

export function PayButton({ label, busy, disabled, onPay }: {
  label: React.ReactNode;
  busy: boolean;
  disabled?: boolean;
  onPay: () => void;
}) {
  return (
    <button type="button" disabled={busy || disabled} aria-busy={busy} onClick={onPay}
      className="inline-flex min-h-12 min-w-0 w-full flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#b74710] px-3 py-2 text-center text-base font-extrabold leading-tight text-white tabular-nums shadow-[0_6px_16px_-7px_#b74710aa] transition-colors enabled:hover:bg-[#963809] enabled:active:bg-[#823109] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b74710] disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-600 disabled:shadow-none sm:min-h-14 sm:rounded-2xl sm:text-lg">
      {busy ? <><Loader2 size={18} aria-hidden className="shrink-0 animate-spin" /><UiText>Opening payment…</UiText></>
        : <><LockKeyhole size={17} aria-hidden className="shrink-0" />{label}</>}
    </button>
  );
}
