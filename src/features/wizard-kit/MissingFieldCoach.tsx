"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";

/**
 * "You missed something" spotlight (owner ask, 2026-12-02).
 *
 * <p>When Submit finds missing fields, the wizard scrolls to the first one and
 * this popup points at it: what is missing, why, and what is still left after
 * it. "Next" moves to the next missing thing; "Got it" closes. The target gets
 * a coloured ring (data-ck-coach-target) while it is pointed at.
 *
 * <p>Finds its target by `[name=field]` or `[data-field=field]`. If the field is
 * not on screen (e.g. inside an editor still opening) it retries for a moment,
 * then shows centred so the message is never lost.
 */
export type CoachItem = { field: string; label: string; message: string };

const FIND_TRIES = 20;

export function MissingFieldCoach({
  items, index, onNext, onClose,
}: {
  items: CoachItem[];
  index: number;
  onNext: () => void;
  onClose: () => void;
}) {
  const item = items[index];
  const [rect, setRect] = useState<DOMRect | null>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const isLast = index >= items.length - 1;

  // Find the field, scroll to it, ring it, and track its position.
  useEffect(() => {
    if (!item) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const find = () => {
      const el = document.querySelector<HTMLElement>(`[name="${item.field}"], [data-field="${item.field}"]`);
      if (!el && tries++ < FIND_TRIES) { timer = setTimeout(find, 100); return; }
      targetRef.current?.removeAttribute("data-ck-coach-target");
      targetRef.current = el;
      if (!el) { setRect(null); return; }
      el.setAttribute("data-ck-coach-target", "");
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => { el.focus({ preventScroll: true }); setRect(el.getBoundingClientRect()); }, 350);
    };
    find();
    const track = () => { if (targetRef.current) setRect(targetRef.current.getBoundingClientRect()); };
    window.addEventListener("scroll", track, true);
    window.addEventListener("resize", track);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("scroll", track, true);
      window.removeEventListener("resize", track);
    };
  }, [item]);

  // Clear the ring when the coach closes.
  useEffect(() => () => targetRef.current?.removeAttribute("data-ck-coach-target"), []);

  // Escape closes, like any popup.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Below the field when there is room, otherwise above it.
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean; arrowLeft: number } | null>(null);
  useLayoutEffect(() => {
    const bubble = bubbleRef.current;
    if (!rect || !bubble) { setPos(null); return; }
    const w = bubble.offsetWidth;
    const h = bubble.offsetHeight;
    const gap = 14;
    const above = rect.bottom + gap + h > window.innerHeight - 90 && rect.top - gap - h > 70;
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - w / 2), window.innerWidth - w - 12);
    const arrowLeft = Math.min(Math.max(20, rect.left + rect.width / 2 - left), w - 20);
    setPos({ top: above ? rect.top - gap - h : rect.bottom + gap, left, above, arrowLeft });
  }, [rect, index]);

  if (!item) return null;
  const rest = items.slice(index + 1);

  return (
    <div
      ref={bubbleRef}
      role="dialog"
      aria-live="assertive"
      aria-label={`Still needed: ${item.label}`}
      className="fixed z-[80] w-[min(340px,calc(100vw-24px))] rounded-2xl bg-stone-900 p-4 text-white shadow-2xl dark:bg-zinc-100 dark:text-zinc-900"
      style={pos
        ? { top: pos.top, left: pos.left }
        : { top: "50%", left: "50%", transform: "translate(-50%, -50%)" }}
    >
      {pos && (
        <span
          aria-hidden
          className="absolute h-3 w-3 rotate-45 bg-stone-900 dark:bg-zinc-100"
          style={{ left: pos.arrowLeft - 6, [pos.above ? "bottom" : "top"]: -6 }}
        />
      )}
      <div className="flex items-start justify-between gap-3">
        <p className="text-2xs font-black uppercase tracking-wider text-amber-300 dark:text-amber-700">
          Still needed · {index + 1} of {items.length}
        </p>
        <button type="button" onClick={onClose} aria-label="Close" className="-m-1 grid h-8 w-8 place-items-center rounded-lg hover:bg-white/10 dark:hover:bg-black/10">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <p className="mt-1 text-base font-bold">{item.label}</p>
      <p className="mt-1 text-sm text-white/85 dark:text-zinc-700">{item.message}</p>
      {rest.length > 0 && (
        <p className="mt-2 text-xs text-white/70 dark:text-zinc-600">
          After this: {rest.map(r => r.label).join(", ")}
        </p>
      )}
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="min-h-10 rounded-xl px-3 text-sm font-bold text-white/80 hover:bg-white/10 dark:text-zinc-700 dark:hover:bg-black/10">
          Got it
        </button>
        {!isLast && (
          <button type="button" onClick={onNext} className="flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--ck-role-accent)] px-4 text-sm font-bold text-white hover:brightness-110">
            Next <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}
