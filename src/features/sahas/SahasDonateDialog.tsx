"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { useUiText } from "@/components/UiText";
import { LeavePrompt } from "@/features/fundraising/LeavePrompt";
import { SahasDonateForm, type SahasDonateState } from "./SahasDonateForm";

/**
 * The donate popup. Deliberately not the Radix dialog: it blocks pointer events outside itself,
 * which would make Razorpay's checkout (appended to the body) unclickable.
 *
 * Leaving mid-donation asks first, every time (owner, 2026-12-15), as on the donate pages: the ✕,
 * Escape, a click outside, a link inside, or the browser's back button. Once a payment has started
 * or finished it closes straight away.
 */
export function SahasDonateDialog({ slug, onClose }: { slug: string; onClose: () => void }) {
  const ui = useUiText();
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);
  const state = useRef<SahasDonateState>({ active: false, amount: null, title: "" });
  const [ask, setAsk] = useState<null | (() => void)>(null);
  const asking = useRef(false);
  asking.current = ask !== null;
  // An extra history entry while open, so the back button closes (or asks) instead of leaving the page.
  const pushed = useRef(false);
  const closing = useRef(false);

  const onState = useCallback((s: SahasDonateState) => { state.current = s; }, []);

  /** Close for real; drops the extra history entry first (same address, so nothing navigates). */
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (pushed.current) { pushed.current = false; history.back(); }
    onClose();
  }, [onClose]);

  /** Every way out goes through here: ask while a donation is in progress, else just go. */
  const requestLeave = useCallback((go: () => void) => {
    if (closing.current || asking.current) return;
    if (state.current.active) setAsk(() => go);
    else go();
  }, []);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    panel.current?.focus();
    if (!pushed.current) { history.pushState(history.state, ""); pushed.current = true; }
    const onKey = (e: KeyboardEvent) => {
      // While the prompt is open, its own Escape means "stay".
      // Stop this key here: the prompt mounts during this same event and would otherwise read it as "stay".
      if (e.key === "Escape" && !asking.current && !panel.current?.querySelector("dialog[open]")) { e.stopPropagation(); requestLeave(close); }
    };
    const onPop = () => {
      if (closing.current) return;
      pushed.current = false; // the browser already took our entry
      if (!state.current.active) { closing.current = true; onClose(); return; }
      // Ask; staying puts the entry back, leaving closes and carries on back.
      setAsk(() => () => { closing.current = true; onClose(); history.back(); });
    };
    // Capture phase: another Escape handler on the page stops the event before a normal listener hears it.
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("popstate", onPop);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      opener?.focus();
    };
  }, [close, onClose, requestLeave]);

  const stay = () => {
    if (!pushed.current && !closing.current) { history.pushState(history.state, ""); pushed.current = true; }
    setAsk(null);
  };

  // Links inside the popup ("Open the full campaign page") go straight there, without asking
  // (owner, 2026-12-15): the donor is choosing to read more, not abandoning the donation.
  const onLinkCapture = (e: React.MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
    e.preventDefault();
    e.stopPropagation();
    const url = new URL(a.href, location.href);
    if (closing.current) return;
    closing.current = true;
    onClose();
    // Replace our extra entry with the new page, so Back returns to where the popup was opened.
    if (url.origin !== location.origin) location.href = url.href;
    else if (pushed.current) { pushed.current = false; router.replace(url.pathname + url.search + url.hash); }
    else router.push(url.pathname + url.search + url.hash);
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 sm:items-center sm:p-4 overscroll-contain"
      onWheel={(e) => e.stopPropagation()}
      onMouseDown={(e) => { if (e.target === e.currentTarget) requestLeave(close); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="sahas-donate-title" tabIndex={-1} onClickCapture={onLinkCapture}
        className="relative max-h-[92dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-2xl bg-white outline-none sm:rounded-2xl lg:h-[min(760px,92dvh)] lg:max-w-[1120px] lg:overflow-hidden dark:bg-zinc-950">
        <button type="button" onClick={() => requestLeave(close)} aria-label={ui("Close")}
          className="absolute end-3 top-3 z-10 flex size-11 items-center justify-center rounded-full text-[#4A3B30] transition-colors hover:bg-black/5 max-lg:bg-white/95 max-lg:shadow-md dark:text-stone-300 max-lg:dark:bg-zinc-900/90">
          <X className="size-5" aria-hidden />
        </button>

        <SahasDonateForm slug={slug} onClose={() => requestLeave(close)} onState={onState} />
      </div>
      <LeavePrompt open={ask !== null} amount={state.current.amount} title={state.current.title}
        onStay={stay} onLeave={() => { const go = ask; setAsk(null); go?.(); }} />
    </div>,
    document.body,
  );
}
