"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { motion, useReducedMotion } from "framer-motion";
import Link from "@/components/AppLink";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Pencil, Plus, ReceiptText, Trash2, X } from "lucide-react";

import { UiText, useUiText } from "@/components/UiText";
import { sahasCampaigns, type FundraiserDetail, type SahasCampaignCard, type SahasCampaignDetail } from "@/lib/api";
import { serif } from "@/features/sahas/sahasUi";

const addButton = "bg-[#e07032] hover:bg-[#c95d22] shadow-[0_0_0_1px_rgba(224,112,50,.10),0_8px_22px_-8px_rgba(224,112,50,.55)] hover:shadow-[0_0_0_1px_rgba(224,112,50,.14),0_10px_28px_-8px_rgba(224,112,50,.7)] font-extrabold text-white transition-colors motion-safe:hover:-translate-y-px";

export const FUNDRAISER_AMOUNTS = [500, 1000, 2500, 5000];

export type GiftCard = Pick<SahasCampaignCard, "slug" | "title" | "city" | "imageUrl" | "amountRaised" | "targetAmount" | "minDonationAmount" | "donationUnitAmount"> & {
  fundraiserId?: number;
  description?: string | null;
  summary?: string | null;
  history?: SahasCampaignDetail["donors"];
};

export function fundraiserCard(detail: FundraiserDetail): GiftCard {
  const { card, supporters } = detail;
  // The leaderboard is sorted by size and truncated at 50. Only a complete list can identify the latest gift.
  const complete = supporters.length === card.donationCount && supporters.every(row => row.amount != null);
  return {
    slug: "fundraiser:" + card.id,
    fundraiserId: card.id,
    description: detail.story,
    title: card.title ?? "Fundraiser",
    city: card.location,
    imageUrl: card.coverUrl,
    targetAmount: card.target,
    amountRaised: card.raised,
    history: complete ? {
      count: card.donationCount,
      recent: [...supporters].sort((a, b) => b.at.localeCompare(a.at)).map(row => ({ name: null, amount: row.amount! })),
      top: [],
    } : null,
  };
}

export function acceptsGift(card: SahasCampaignCard) {
  const unit = unitOf(card) ?? 1;
  return card.phase === "OPEN" && card.moneyOpen && card.collectsMoney &&
    (card.targetAmount ?? 0) - (card.amountRaised ?? 0) >= Math.ceil(minOf(card) / unit) * unit;
}

const money = (n: number) => "\u20b9" + n.toLocaleString("en-IN");
/**
 * The one tag over the amount cards, for campaigns and fundraisers alike (owner, 2026-12-18):
 * nothing given yet, "Be the first" on the first card; otherwise "Most popular" on the second.
 * `amount` is undefined (no tag) when that card doesn't exist.
 */
export function donationBadge(raised: number | null | undefined, options: number[]) {
  return (raised ?? 0) > 0
    ? { amount: options[1] as number | undefined, label: "Most popular" }
    : { amount: options[0] as number | undefined, label: "Be the first" };
}

export function GiftBadge({ label }: { label: string }) {
  const ui = useUiText();
  return <small aria-hidden="true" className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#45291b] px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white">{ui(label)}</small>;
}

export const MIN = 1;
/**
 * A campaign that sells in units (one ration kit, one blanket) sets "amount per unit" in the admin.
 * Then a donation must be a whole multiple of it: ₹800 or ₹1,600, never ₹1,000. The server enforces it too.
 */
export const unitOf = (card: { donationUnitAmount?: number | null } | undefined): number | null =>
  card?.donationUnitAmount && card.donationUnitAmount > 0 ? card.donationUnitAmount : null;
/** The smallest gift this campaign accepts: its own setting, else ₹1. */
export const minOf = (card: { minDonationAmount?: number | null } | undefined): number =>
  card?.minDonationAmount && card.minDonationAmount > 0 ? card.minDonationAmount : MIN;
export const fitsUnit = (amount: number, unit: number | null) => unit === null || (amount >= unit && amount % unit === 0);
/** Buttons offered when a unit is set and the page has no amounts list of its own. */
export const UNIT_STEPS = [1, 2, 3, 5, 10];
export const PRESETS = [101, 251, 501, 1001, 2001, 5001];

export function SummaryButton({ children }: { children: React.ReactNode }) {
  const ui = useUiText();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => {
      setOpen(true);
      dialog.current?.showModal();
    }} className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg px-1 text-xs font-semibold text-[#9b3e10] hover:bg-orange-50 dark:text-orange-200 dark:hover:bg-zinc-800">
      <ReceiptText size={15} aria-hidden /><UiText>Summary</UiText>
    </button>
    <dialog ref={dialog} aria-label={ui("Your donation summary")} onClose={() => setOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-24px)] max-w-md overflow-y-auto overscroll-contain rounded-2xl border-0 bg-white p-0 text-start text-stone-900 shadow-xl backdrop:bg-black/50 dark:bg-zinc-900 dark:text-stone-100">
      {open && <div className="p-3">
        {children}
        <button type="button" onClick={() => dialog.current?.close()} className="mt-3 min-h-11 w-full cursor-pointer rounded-xl bg-[#ad4614] font-bold text-white hover:bg-[#91370e]">
          <UiText>Back to checkout</UiText>
        </button>
      </div>}
    </dialog>
  </>;
}

export function GiftSummary({ lines, tipValue, paidCount, review, hidePayments }: {
  review?: boolean;
  /** Leave out the "Payment 1 of 2" box; the page explains the split by its pay button instead. */
  hidePayments?: boolean;
  lines: { card: GiftCard; amount: number }[];
  tipValue: number;
  paidCount: number;
}) {
  const total = lines.reduce((sum, line) => sum + line.amount, tipValue);
  const ui = useUiText();
  const current = lines[paidCount];
  const payment = review && !hidePayments && lines.length > 1 && current
    ? paymentAmounts(lines.slice(0, paidCount).reduce((sum, line) => sum + line.amount, 0), current.amount, total - tipValue, tipValue)
    : null;
  return <section className="rounded-2xl border border-[#e5d4c6] bg-[#fcf8f4] p-4 text-sm dark:border-zinc-700 dark:bg-zinc-900">
    <h3 className={`${serif} m-0 mb-3 text-xl`}><UiText>Your donation summary</UiText></h3>
    {lines.map(({card, amount: gift}, index) => <div key={card.slug} className="flex items-center gap-3 border-b border-[#e6dbd0] py-2.5 last:border-0 dark:border-zinc-700">
      {card.imageUrl && <img src={card.imageUrl} alt="" className="size-10 shrink-0 rounded-lg object-cover" />}
      <span className="min-w-0 flex-1 font-medium">{card.title}{(index < paidCount) && <small className="ms-2 text-emerald-700 dark:text-emerald-300"><UiText>Paid</UiText></small>}</span><b className="shrink-0 tabular-nums">{money(gift)}</b></div>)}
    <div className="flex justify-between gap-3 py-3 text-[#68564b] dark:text-stone-300"><UiText>Support CauseKind</UiText><span>{money(tipValue)}</span></div>
    <div className="flex items-center justify-between border-t border-dashed border-[#ccb7a7] pt-3 text-lg font-bold"><UiText>Total</UiText><span>{money(total)}</span></div>
    {payment && <div aria-live="polite" className="mt-3 rounded-xl bg-[#f7e9db] px-3 py-2.5 dark:bg-zinc-800">
      <div className="flex items-baseline justify-between gap-2 font-bold">
        <span>{ui("Payment")} {paidCount + 1} {ui("of")} {lines.length}</span>
        <span className="tabular-nums">{money(payment.due)}</span>
      </div>
      <p className="m-0 text-xs leading-relaxed text-stone-700 dark:text-stone-300">{current.card.title}</p>
      <div className="mt-1 flex justify-between gap-2 text-xs">
        {payment.remaining > 0 ? <><UiText>Remaining after payment</UiText><b>{money(payment.remaining)}</b></>
          : <><UiText>Already paid</UiText><b>{money(payment.paid)}</b></>}
      </div>
    </div>}
  </section>;
}

export function paymentAmounts(prior: number, amount: number, subtotal: number, support: number) {
  // Round cumulative support so that the charges add up to the displayed total.
  const cumulative = (base: number) => base + (subtotal ? Math.round(base * support / subtotal) : 0);
  const paid = cumulative(prior);
  const due = cumulative(prior + amount) - paid;
  const total = subtotal + support;
  return { due, support: due - amount, paid, total, remaining: total - paid - due };
}

export function validGift(card: GiftCard, value: number) {
  const remaining = card.fundraiserId && card.targetAmount == null ? Infinity : (card.targetAmount ?? 0) - (card.amountRaised ?? 0);
  return Number.isFinite(value) && value >= minOf(card) && value <= remaining && fitsUnit(value, unitOf(card));
}

function campaignOptions(card: GiftCard) {
  const max = card.fundraiserId && card.targetAmount == null ? Infinity : Math.floor((card.targetAmount ?? 0) - (card.amountRaised ?? 0));
  const unit = unitOf(card) ?? 1;
  const minimum = Math.ceil(minOf(card) / unit) * unit;
  const presets = card.fundraiserId ? FUNDRAISER_AMOUNTS : PRESETS;
  const choices = unitOf(card) ? UNIT_STEPS.map(n => n * unit) : presets;
  const amounts = choices.filter(n => n >= minimum && n <= max).slice(0, 3);
  if (!amounts.length) amounts.push(card.fundraiserId ? max : minimum);
  return { amounts, max, minimum, unit };
}

export function CampaignPicker({ cards, extras, setExtras }: {
  cards: GiftCard[];
  extras: Record<string, string>;
  setExtras: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}) {
  const ui = useUiText();
  const heading = ui("Causes you need to know");
  const [preview, setPreview] = useState<GiftCard | null>(null);
  const drag = useRef<{ id: number; x: number; left: number; moved: boolean } | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editCopy, setEditCopy] = useState(0); // which copy of the card is turned over
  const active = cards.find(card => card.slug === editing && extras[card.slug] !== undefined);
  const reduce = useReducedMotion();
  const [edges, setEdges] = useState({ first: true, last: false });
  // Phones (owner, 2026-12-19): the row moves by itself and loops, and an added campaign goes to the
  // end of the row, out of view, so the donor sees the next cause rather than the one just added.
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.("(max-width: 1023.98px)");
    if (!query) return;
    const sync = () => setPhone(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  const added = Object.keys(extras).map(slug => cards.find(card => card.slug === slug)).filter((card): card is GiftCard => !!card);
  const ordered = phone ? [...cards.filter(card => extras[card.slug] === undefined), ...added] : cards;
  const [rtl, setRtl] = useState(false);
  useEffect(() => { setRtl(getComputedStyle(document.documentElement).direction === "rtl"); }, []);
  const loop = phone && !reduce && !rtl && ordered.length > 1;
  const hold = useRef(0); // until when (ms) the row stays still after a touch
  const busyRow = !!active || !!preview;
  // The moving row slides a track with a transform rather than scrolling: scrollLeft only takes
  // whole pixels, so a slow scroll stepped and shook. Three copies of the cards; the track stays
  // on the middle one and jumps a copy's width when it passes an end, which looks the same.
  const track = useRef<HTMLDivElement>(null);
  const glide = useRef({
    pos: 0, vel: 0, target: null as number | null, placed: false, dragged: false,
    drag: null as null | { id: number; x: number; y: number; start: number; moved: boolean; lastX: number; lastT: number; v: number },
  });
  useEffect(() => {
    const el = track.current;
    if (!loop || !el) return;
    const g = glide.current;
    g.placed = false;
    // One copy's width: where the second copy starts.
    const span = () => {
      const first = el.children[0] as HTMLElement | undefined;
      const copy = el.children[ordered.length] as HTMLElement | undefined;
      return first && copy ? copy.offsetLeft - first.offsetLeft : 0;
    };
    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(now - last, 64) : 0;
      last = now;
      const w = span();
      if (w > 0) {
        if (!g.placed) { g.pos = w; g.placed = true; }
        if (!g.drag) {
          if (g.target !== null) {
            const gap = g.target - g.pos;
            if (Math.abs(gap) < 0.5) { g.pos = g.target; g.target = null; }
            else g.pos += gap * Math.min(1, dt / 110);
          } else if (Math.abs(g.vel) > 0.02) {
            g.pos += g.vel * dt; // a flick carries on and slows down
            g.vel *= Math.pow(0.996, dt);
          } else {
            g.vel = 0;
            if (!document.hidden && !busyRow && now > hold.current && !el.querySelector(":focus-visible")) g.pos += dt * 0.03; // about 30px a second
          }
        }
        let shift = 0;
        while (g.pos + shift >= 2 * w) shift -= w;
        while (g.pos + shift < w) shift += w;
        if (shift) {
          g.pos += shift;
          if (g.target !== null) g.target += shift;
          if (g.drag) g.drag.start += shift;
        }
        el.style.transform = `translate3d(${-g.pos}px,0,0)`;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [loop, ordered.length, busyRow]);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const measure = () => {
      const offset = Math.abs(el.scrollLeft);
      setEdges({ first: offset < 2, last: offset + el.clientWidth >= el.scrollWidth - 2 });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener("scroll", measure);
    measure();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [cards]);

  function move(direction: number) {
    hold.current = performance.now() + 3500;
    if (loop) {
      const g = glide.current;
      const first = track.current?.firstElementChild;
      if (!first) return;
      g.vel = 0;
      g.target = (g.target ?? g.pos) + direction * (first.getBoundingClientRect().width + 12);
      return;
    }
    const el = rail.current;
    if (!el?.firstElementChild) return;
    const step = el.firstElementChild.getBoundingClientRect().width + 12;
    const sign = getComputedStyle(el).direction === "rtl" ? -1 : 1;
    el.scrollBy({ left: direction * sign * step, behavior: reduce ? "instant" : "smooth" });
  }


  // Brings a card that is cut off at an edge fully into the moving row.
  function reveal(card: Element | null | undefined) {
    const view = rail.current;
    if (!card || !view) return;
    const box = card.getBoundingClientRect();
    const frame = view.getBoundingClientRect();
    const g = glide.current;
    g.vel = 0;
    if (box.left < frame.left) g.target = g.pos - (frame.left - box.left);
    else if (box.right > frame.right) g.target = g.pos + (box.right - frame.right);
  }

  function update(slug: string, amount?: string) {
    // "Added successfully" (owner, 2026-12-19), as a floating note so the page doesn't jump.
    if (amount !== undefined && extras[slug] === undefined) {
      const title = cards.find(card => card.slug === slug)?.title;
      toast.success(ui("Added successfully"), { id: "campaign-added", description: title ?? undefined, duration: 3500 });
    }
    if (amount === undefined || extras[slug] === undefined) setEditing(null);
    setExtras(previous => {
      const next = { ...previous };
      if (amount === undefined) delete next[slug];
      else next[slug] = amount;
      return next;
    });
  }

  function renderCard(card: GiftCard, copy: boolean, index: number) {
        const chosen = extras[card.slug] !== undefined;
        const flipped = active?.slug === card.slug && editCopy === index;
        const base = campaignOptions(card).amounts[0];
        const amount = Number(extras[card.slug]);
        // The copies in a moving row can be tapped (they are on screen as often as the cards) but
        // are skipped by the keyboard and screen readers.
        const skip = copy ? -1 : undefined;
        const width = loop ? "w-[min(91cqw,310px)] @[540px]:w-[calc((100cqw-12px)/2)]" : "w-[min(91%,310px)] @[540px]:w-[calc((100%-12px)/2)]";
        return <article key={loop ? `${Math.floor(index / ordered.length)}-${card.slug}` : card.slug} aria-hidden={copy || undefined}
          className={`relative grid shrink-0 snap-start [perspective:900px] ${cards.length === 1 ? "w-full" : width}`}>
          <div inert={flipped} aria-hidden={flipped}
            className={`relative col-start-1 row-start-1 flex min-w-0 flex-col justify-between gap-1 rounded-2xl border bg-white p-2 ps-[36%] [backface-visibility:hidden] motion-safe:transition-transform motion-safe:duration-300 dark:bg-zinc-900 ${flipped ? "[transform:rotateY(-180deg)]" : ""} ${chosen ? "border-[#ce692e] ring-1 ring-inset ring-[#ce692e]" : "border-[#e3d6c8] dark:border-zinc-700"}`}>
            <button type="button" tabIndex={skip} aria-haspopup="dialog" aria-label={ui("View details") + " " + card.title}
              onClick={() => setPreview(card)}
              className="group flex min-w-0 flex-1 cursor-pointer flex-col gap-1 text-start">
              <span className="absolute inset-y-2 start-2 w-[30%] overflow-hidden rounded-xl bg-[#efe3d7]">
                {card.imageUrl && <img src={card.imageUrl} alt="" loading="lazy"
                  className="size-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105" />}
                {chosen && <span aria-hidden className="absolute start-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-[#1E7A4F] text-white shadow-[0_0_0_2px_#fff]">
                  <Check size={14} strokeWidth={3} />
                </span>}
              </span>
              {/* No location on these cards (owner, 2026-12-18). */}
              {chosen && <span className="inline-flex items-center gap-1 self-start rounded-full bg-emerald-50 px-2 text-xs font-bold text-[#195941]">
                <Check size={13} strokeWidth={3} aria-hidden /><UiText>Added</UiText>
              </span>}
              <span className={`${serif} line-clamp-2 text-[15px] leading-[1.24] text-[#2e1c12] group-hover:text-[#a84312] dark:text-stone-100`}>{card.title}</span>
            </button>
            {chosen ? (
              <button type="button" tabIndex={skip} aria-label={ui("Edit amount") + " " + card.title}
                onClick={event => {
                  const article = event.currentTarget.closest("article");
                  if (loop) reveal(article);
                  else article?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
                  setEditCopy(index);
                  setEditing(card.slug);
                }}
                className="flex min-h-10 cursor-pointer flex-wrap items-center justify-between gap-1 rounded-xl bg-[#fbede1] px-2 text-xs font-bold text-[#90360f] hover:bg-orange-100">
                <span className="break-all text-sm tabular-nums">{validGift(card, amount) ? money(amount) : ui("Check amount")}</span>
                <span className="inline-flex items-center gap-1"><Pencil size={12} aria-hidden /><UiText>Edit</UiText></span>
              </button>
            ) : (
              <button type="button" tabIndex={skip} aria-label={ui(card.fundraiserId ? "Add fundraiser" : "Add campaign") + " " + card.title}
                onClick={() => update(card.slug, String(base))}
                className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-1 rounded-xl text-sm ${addButton}`}>
                <Plus size={15} strokeWidth={2.5} aria-hidden />{ui("Add")} {money(base)}
              </button>
            )}
          </div>
          {flipped && <CampaignAmount card={card} amount={extras[card.slug]} update={update} done={() => setEditing(null)} />}
        </article>;
  }

  return <section aria-label={heading} className="@container min-w-0 border-t border-[#e6dad0] pt-3 dark:border-zinc-700">
    <div className="mb-1 flex items-center justify-between gap-2">
      <h2 className={`${serif} m-0 text-lg leading-tight`}>{heading}</h2>
      {(loop || !(edges.first && edges.last)) && <div className="flex shrink-0 gap-1.5">
        <button type="button" aria-label={ui("Previous campaign")} disabled={!loop && edges.first} onClick={() => move(-1)}
          className="grid size-9 place-items-center rounded-full border border-stone-300 hover:border-orange-600 disabled:opacity-35 dark:border-zinc-600">
          <ArrowLeft size={17} aria-hidden className="rtl:rotate-180" />
        </button>
        <button type="button" aria-label={ui("Next campaign")} disabled={!loop && edges.last} onClick={() => move(1)}
          className="grid size-9 place-items-center rounded-full border border-stone-300 hover:border-orange-600 disabled:opacity-35 dark:border-zinc-600">
          <ArrowRight size={17} aria-hidden className="rtl:rotate-180" />
        </button>
      </div>}
    </div>
    <p className="m-0 mb-2 font-sans text-sm font-medium leading-5 text-[#994115] dark:text-[#f0b97a]">
      <UiText>A little more can fill a lunchbox.</UiText>
    </p>

    {loop ? <div ref={rail}
      onDragStart={event => event.preventDefault()}
      onPointerDown={event => {
        const g = glide.current;
        g.dragged = false;
        if (event.button !== 0 || (event.target as Element).closest("input, textarea, select")) return;
        g.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: g.pos, moved: false, lastX: event.clientX, lastT: event.timeStamp, v: 0 };
        g.vel = 0;
        g.target = null;
        hold.current = performance.now() + 3500;
      }}
      onPointerMove={event => {
        const d = glide.current.drag;
        if (!d || d.id !== event.pointerId) return;
        const dx = event.clientX - d.x;
        if (!d.moved) {
          if (Math.abs(dx) < 6) return;
          // Mostly up or down: that is the page scrolling, not the row.
          if (Math.abs(event.clientY - d.y) > Math.abs(dx)) { glide.current.drag = null; return; }
          event.currentTarget.setPointerCapture(event.pointerId);
          d.moved = true;
        }
        glide.current.pos = d.start - dx;
        const dt = event.timeStamp - d.lastT;
        if (dt > 0) d.v = 0.8 * (-(event.clientX - d.lastX) / dt) + 0.2 * d.v;
        d.lastX = event.clientX;
        d.lastT = event.timeStamp;
      }}
      onPointerUp={event => {
        const g = glide.current;
        const d = g.drag;
        if (!d || d.id !== event.pointerId) return;
        g.dragged = d.moved;
        // A finger that stopped before lifting leaves the row where it is.
        g.vel = d.moved && event.timeStamp - d.lastT < 80 ? Math.max(-3, Math.min(3, d.v)) : 0;
        g.drag = null;
        hold.current = performance.now() + 3500;
      }}
      onPointerCancel={() => { glide.current.drag = null; }}
      onClickCapture={event => {
        if (glide.current.dragged && event.detail > 0) {
          event.preventDefault();
          event.stopPropagation();
        }
        glide.current.dragged = false;
      }}
      className="select-none overflow-x-clip pb-1 pt-1 [touch-action:pan-y] [@media(any-pointer:fine)]:cursor-grab active:cursor-grabbing">
      <div ref={track} className="flex w-max gap-3 will-change-transform">
        {[...ordered, ...ordered, ...ordered].map((card, index) => renderCard(card, Math.floor(index / ordered.length) !== 1, index))}
      </div>
    </div> : <div ref={rail}
      onDragStart={event => event.preventDefault()}
      onPointerDown={event => {
        drag.current = null;
        const el = event.currentTarget;
        if (event.pointerType !== "mouse" || event.button !== 0 || el.scrollWidth <= el.clientWidth ||
            (event.target as Element).closest("input, textarea, button:not([aria-haspopup])")) return;
        drag.current = { id: event.pointerId, x: event.clientX, left: el.scrollLeft, moved: false };
      }}
      onPointerMove={event => {
        const start = drag.current;
        if (!start || start.id !== event.pointerId || !(event.buttons & 1)) return;
        const dx = event.clientX - start.x;
        if (!start.moved) {
          if (Math.abs(dx) < 5) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          start.moved = true;
        }
        event.currentTarget.scrollLeft = start.left - dx;
      }}
      onPointerCancel={() => { drag.current = null; }}
      onClickCapture={event => {
        if (drag.current?.moved && event.detail > 0) {
          event.preventDefault();
          event.stopPropagation();
        }
        drag.current = null;
      }}
      className={`flex select-none [&_input]:select-text [@media(any-pointer:fine)]:cursor-grab active:cursor-grabbing snap-x snap-mandatory gap-3 overflow-x-auto pb-1 pt-1 [scrollbar-width:none] [@media(any-pointer:fine)]:snap-none [@media(any-pointer:fine)]:[scrollbar-width:thin] [scrollbar-color:#bd7045_transparent]`}>
      {ordered.map((card, index) => renderCard(card, false, index))}
    </div>}
    {preview && <GiftPreview card={preview} added={extras[preview.slug] !== undefined}
      close={() => setPreview(null)} add={() => update(preview.slug, String(campaignOptions(preview).amounts[0]))} />}
  </section>;
}

function GiftPreview({ card, added, close, add }: {
  card: GiftCard; added: boolean; close: () => void; add: () => void;
}) {
  const ui = useUiText();
  const dialog = useRef<HTMLDialogElement>(null);
  const [story, setStory] = useState(card.description || card.summary);
  // The campaign's photos and tags, shown as on its own page on a phone (owner, 2026-12-18).
  const [photos, setPhotos] = useState<string[]>(card.imageUrl ? [card.imageUrl] : []);
  const [category, setCategory] = useState<string | null>(null);
  const [badge, setBadge] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const step = (delta: number) => setShown(i => (i + delta + photos.length) % photos.length);
  const href = card.fundraiserId ? `/fundraisers/${card.fundraiserId}` : `/sahas/${encodeURIComponent(card.slug)}`;
  const raised = card.amountRaised ?? 0;
  const target = card.targetAmount ?? 0;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      el.close();
      root.style.overflow = overflow;
    };
  }, []);
  useEffect(() => {
    if (card.fundraiserId) return;
    let live = true;
    sahasCampaigns.detail(card.slug).then(detail => {
      if (!live) return;
      if (!card.description && detail.description) setStory(detail.description);
      const gallery = (detail.page?.gallery ?? []).map(g => g.url).filter((u): u is string => !!u);
      setPhotos([...new Set([...(card.imageUrl ? [card.imageUrl] : []), ...gallery])]);
      setCategory(detail.category ?? null);
      setBadge(detail.page?.heroBadge ?? null);
    }).catch(() => {});
    return () => { live = false; };
  }, [card]);

  return <dialog ref={dialog} aria-label={card.title} onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close(); }}
    className="fixed inset-0 m-auto mt-auto mb-0 w-full max-w-[540px] max-h-[92dvh] overflow-hidden rounded-t-3xl border-0 bg-white p-0 text-[#291a12] shadow-xl backdrop:bg-black/55 sm:mb-auto sm:rounded-3xl dark:bg-zinc-900 dark:text-stone-100">
    <div className="flex max-h-[92dvh] flex-col">
      <button type="button" aria-label={ui("Close preview")} onClick={close}
        className="absolute end-3 top-3 z-10 grid size-11 cursor-pointer place-items-center rounded-full bg-white text-stone-800 shadow-md">
        <X size={20} aria-hidden />
      </button>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        {photos.length > 0 && <div className="relative h-[min(34dvh,280px)] overflow-hidden bg-[#efe3d7] touch-pan-y"
          onTouchStart={e => { const t = e.touches[0]; touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }}
          onTouchEnd={e => {
            const from = touch.current; touch.current = null;
            const t = e.changedTouches[0];
            if (!from || photos.length < 2) return;
            const dx = t.clientX - from.x;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(t.clientY - from.y)) step(dx < 0 ? 1 : -1);
          }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={photos[shown]} src={photos[shown]} alt="" className="h-full w-full object-cover object-[center_35%]" />
          {badge && <span className="pointer-events-none absolute start-3.5 top-3.5 max-w-[60%] rounded-full bg-[#e07032] px-3 py-1.5 text-xs font-bold leading-snug text-white shadow-[0_2px_8px_#44210c20]">{badge}</span>}
          {category && <span className="pointer-events-none absolute bottom-11 start-3.5 flex max-w-[78%] items-center gap-1.5 rounded-full bg-[#fffaf3f2] px-3 py-1.5 text-xs font-bold leading-snug text-[#71320e] shadow-[0_2px_8px_#44210c20,inset_0_0_0_1px_#fff8] backdrop-blur-md">
            <span aria-hidden className="size-[.46rem] shrink-0 rounded-full bg-[#e07032] shadow-[0_0_0_3px_#ffab6040]" />{category}</span>}
          {photos.length > 1 && <div className="absolute inset-x-0 bottom-1 flex justify-center" dir="ltr">
            {photos.map((u, i) => (
              <button key={u} type="button" onClick={() => setShown(i)} aria-pressed={i === shown} aria-label={`${ui("Show photo")} ${i + 1}`}
                className={`grid h-9 cursor-pointer place-items-center border-0 bg-transparent p-0 ${i === shown ? "w-8" : "w-6"}`}>
                <span className={`block h-[.48rem] rounded-full ${i === shown ? "w-[1.35rem] bg-[#e07032] shadow-[0_0_0_1px_#fff9ee,0_1px_6px_#73381366]" : "w-[.48rem] bg-white shadow-[0_0_0_1px_#23160888,0_1px_5px_#23160880]"}`} />
              </button>
            ))}
          </div>}
        </div>}
        <div className={`space-y-3 p-5 sm:p-6 ${photos.length ? "" : "pe-16"}`}>
          <h2 className={`${serif} text-2xl leading-tight`}>{card.title}</h2>
          <Link href={href} target="_blank" rel="noopener noreferrer"
            className="group inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#d99770] bg-[#fff8f2] px-4 text-sm font-bold text-[#963b10]! no-underline transition-colors hover:border-[#ad4614] hover:bg-[#ffeddd] focus-visible:outline-2 focus-visible:outline-offset-2 dark:border-orange-800 dark:bg-orange-950 dark:text-orange-100!">
            <UiText>View full campaign</UiText>
            <span className="sr-only"><UiText>Opens in a new tab</UiText></span>
            <ArrowUpRight size={16} aria-hidden className="shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5" />
          </Link>
          <div className="flex flex-col gap-2 text-sm">
            <span><b>{money(raised)}</b> {ui("raised")} {target > 0 && <span>{ui("of")} {money(target)}</span>}</span>
            {target > 0 && <div className="h-2 overflow-hidden rounded-full bg-stone-200">
              <div className="h-full rounded-full bg-[#df7031]" style={{ width: Math.min(100, raised / target * 100) + "%" }} />
            </div>}
          </div>
          {story && <p className="whitespace-pre-line text-[15px] leading-relaxed [overflow-wrap:anywhere]">{story}</p>}
        </div>
      </div>
      <div className="grid shrink-0 gap-2 border-t border-stone-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-zinc-700">
        <button type="button" onClick={() => { if (!added) add(); close(); }}
          className={`flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl ${addButton}`}>
          {added ? <><Check size={18} aria-hidden />{ui("Added")} · {ui("Back to checkout")}</> :
            <><Plus size={18} aria-hidden />{ui("Add")} {money(campaignOptions(card).amounts[0])}</>}
        </button>
      </div>
    </div>
  </dialog>;
}

function CampaignAmount({ card, amount, update, done }: {
  done: () => void;
  card: GiftCard;
  amount: string;
  update: (slug: string, amount?: string) => void;
}) {
  const ui = useUiText();
  const { minimum, max, amounts, unit } = campaignOptions(card);
  const [detail, setDetail] = useState<SahasCampaignDetail | null>(null);
  useEffect(() => {
    if (card.fundraiserId) return;
    let active = true;
    sahasCampaigns.detail(card.slug).then(detail => {
      if (active && detail.card.slug === card.slug) setDetail(detail);
    }).catch(() => {});
    return () => { active = false; };
  }, [card.slug, card.fundraiserId]);
  const badge = donationBadge((detail?.card ?? card).amountRaised, amounts);
  const value = Number(amount);
  const invalid = !validGift(card, value);
  const reduce = useReducedMotion();
  return <motion.fieldset className="col-start-1 row-start-1 flex min-w-0 flex-col justify-between gap-2 rounded-[20px] border border-[#ce692e] bg-white p-3 text-sm shadow-sm [backface-visibility:hidden] dark:bg-zinc-900"
    initial={reduce ? false : { rotateY: 180 }} animate={{ rotateY: 0 }} transition={{ duration: 0.3, ease: "easeOut" }}>
    <legend className="sr-only">{card.title}</legend>
    <div className="-mx-1 -mt-1 flex items-center gap-2 rounded-[13px] bg-[#fbefe4] p-2 dark:bg-[#45291b]">
      {card.imageUrl && <img src={card.imageUrl} alt="" className="size-10 shrink-0 rounded-lg object-cover" />}
      <strong className="min-w-0 text-[13px] leading-snug">{card.title}</strong>
    </div>
    <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${amounts.length}, minmax(0, 1fr))` }}>
      {amounts.map(n => <button key={n} type="button" aria-pressed={n === value} onClick={() => update(card.slug, String(n))}
        className="relative min-h-11 cursor-pointer rounded-xl border border-[#dfd0c3] bg-white text-xs font-bold tabular-nums hover:border-[#af4714] aria-pressed:border-[#ac4513] aria-pressed:bg-[#ac4513] aria-pressed:text-white dark:border-zinc-600 dark:bg-zinc-800">
        {money(n)}
        {badge.amount === n && <GiftBadge label={badge.label} />}
      </button>)}
    </div>
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-semibold">
      <span className="flex flex-wrap justify-between gap-1"><UiText>Custom amount</UiText>
        <small className="text-stone-500 dark:text-stone-400">{money(minimum)}{Number.isFinite(max) && `–${money(max)}`}</small>
      </span>
      <span className="flex min-h-10 items-center gap-1 rounded-lg border border-[#d9c9b8] bg-white px-3 text-base font-semibold focus-within:ring-2 focus-within:ring-orange-600 dark:border-zinc-600 dark:bg-zinc-800">
        ₹<input aria-label={card.title + " " + ui("Amount")} aria-invalid={invalid} value={amount} inputMode="numeric" maxLength={9}
          className="w-full min-w-0 bg-transparent tabular-nums outline-none" onChange={e => update(card.slug, e.target.value.replace(/\D/g, ""))} />
      </span>
    </label>
    {invalid && <p role="alert" className="mt-2 text-xs text-red-700 dark:text-red-300">{value < minimum || value > max
      ? `${ui("Enter an amount")} ${money(minimum)}–${money(max)}`
      : `${ui("Give in multiples of")} ${money(unit)}`}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => update(card.slug)} className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl px-1 text-xs font-semibold text-[#9b381e] hover:bg-orange-100 dark:text-orange-200 dark:hover:bg-orange-950">
        <Trash2 size={14} aria-hidden /><UiText>Remove</UiText>
      </button>
      <button type="button" disabled={invalid} onClick={done} className="min-h-10 flex-1 cursor-pointer rounded-xl bg-[#aa4516] px-2 font-bold text-white hover:bg-[#90360f] disabled:opacity-50"><UiText>Done</UiText></button>
    </div>
  </motion.fieldset>;

}
