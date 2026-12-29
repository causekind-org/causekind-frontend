"use client";

import { createPortal } from "react-dom";
import { LandingText, LandingAttributes } from "@/components/LandingTranslation";


import { useEffect, useRef, useState } from "react";
import Link from "@/components/AppLink";
import { Bell, CheckCheck, Handshake, ShieldCheck, Info, X, AlertCircle, PartyPopper, ArrowRight, MessageCircle } from "lucide-react";
import { useNotifications, type AppNotification } from "@/hooks/useNotifications";
import { useAuth } from "@/hooks/useAuth";
import { useTilt } from "@/hooks/useTilt";
import { soundForWhatsAppNotice } from "@/features/whatsapp-admin/whatsAppMessageSound";

function timeAgo(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(ts).toLocaleDateString("en-GB");
}

function NotifWrapper({ link, className, children }: { link?: string | null; className: string; children: React.ReactNode }) {
  const isLink = Boolean(link);
  const finalClass = isLink 
    ? className 
    : className.replace(/hover:[^\s]+/g, '').replace(/\bgroup\b/g, '').replace(/\btransition-colors\b/g, '').replace(/\s+/g, ' ').trim();
  
  if (isLink) {
    return <Link href={link!} className={finalClass}>{children}</Link>;
  }
  return <div className={finalClass}>{children}</div>;
}

// Each notification type gets its own visual layout so the tray is scannable:
// match = action card with a CTA chip, approved = emerald accent-bar row,
// rejected = red alert card, fulfilled = celebration gradient, info = compact row.
/** The offer a "Your donation was distributed" notice points at (its link: /dashboard?tab=history&offer=<id>). */
export function proofOfferId(link?: string | null): number | null {
  const id = Number(/[?&]offer=(\d+)/.exec(link ?? "")?.[1]);
  return Number.isFinite(id) && id > 0 ? id : null;
}

export function NotifItem({ n }: { n: AppNotification }) {
  const when = (
    <span className="text-3xs text-stone-400 dark:text-stone-500 font-medium shrink-0 whitespace-nowrap">
      {timeAgo(n.receivedAt)}
    </span>
  );

  if (n.type === "match") {
    return (
      <NotifWrapper link={n.link} className="block mx-1.5 mb-1 sm:mx-2 sm:mb-1.5 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/60 dark:bg-sky-950/30 px-3 py-2.5 sm:px-3.5 sm:py-3 hover:border-sky-400 dark:hover:border-sky-700 transition-colors group">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-sky-100 dark:bg-sky-900/40 flex items-center justify-center shrink-0">
            <Handshake className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-bold text-stone-900 dark:text-stone-100 leading-tight">{n.title}</p>
              {when}
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">{n.body}</p>
            {n.link && (
              <span className="inline-flex items-center gap-1 mt-2 text-2xs font-bold text-sky-700 dark:text-sky-300 bg-sky-100 dark:bg-sky-900/50 rounded-full px-2.5 py-1 group-hover:gap-1.5 transition-all"><LandingText>
                Take action </LandingText><ArrowRight className="w-3 h-3" />
              </span>
            )}
          </div>
        </div>
      </NotifWrapper>
    );
  }

  if (n.type === "approved") {
    return (
      <NotifWrapper link={n.link} className="flex items-start gap-2.5 sm:gap-3 mx-1.5 mb-1 sm:mx-2 sm:mb-1.5 rounded-lg border-l-4 border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/25 pl-2.5 pr-3 py-2 sm:pl-3 sm:pr-3.5 sm:py-2.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors">
        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300 leading-tight">{n.title}</p>
            {when}
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">{n.body}</p>
        </div>
      </NotifWrapper>
    );
  }

  if (n.type === "rejected") {
    return (
      <NotifWrapper link={n.link} className="block mx-1.5 mb-1 sm:mx-2 sm:mb-1.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/25 px-3 py-2.5 sm:px-3.5 sm:py-3 hover:border-red-300 dark:hover:border-red-800 transition-colors">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-bold text-red-700 dark:text-red-400 leading-tight">{n.title}</p>
              {when}
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">{n.body}</p>
          </div>
        </div>
      </NotifWrapper>
    );
  }

  if (n.type === "fulfilled") {
    return (
      <NotifWrapper link={n.link} className="block mx-1.5 mb-1 sm:mx-2 sm:mb-1.5 rounded-xl bg-gradient-to-r from-amber-50 to-[var(--ck-role-soft)] dark:from-amber-950/30 dark:to-[var(--ck-role-accent)]/10 border border-amber-200/70 dark:border-amber-900/50 px-3 py-2.5 sm:px-3.5 sm:py-3 hover:border-amber-300 dark:hover:border-amber-800 transition-colors">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[var(--ck-role-accent)]/10 dark:bg-[var(--ck-role-secondary)]/15 flex items-center justify-center shrink-0">
            <PartyPopper className="w-4 h-4 text-[var(--ck-role-accent)] dark:text-[var(--ck-role-secondary)]" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-extrabold text-[var(--ck-role-accent)] dark:text-[var(--ck-role-secondary)] leading-tight">{n.title}</p>
              {when}
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5 leading-relaxed">{n.body}</p>
          </div>
        </div>
      </NotifWrapper>
    );
  }

  // proof_published: the whole card opens History at that offer; two actions under the text.
  if (n.type === "proof_published") {
    const offerId = proofOfferId(n.link);
    const history = offerId ? `/dashboard?tab=history&offer=${offerId}` : "/dashboard?tab=history";
    return (
      <div data-testid="notification-proof-published" className="relative mx-1.5 mb-1 sm:mx-2 sm:mb-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 px-3 py-2.5 sm:px-3.5 sm:py-3 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors">
        <div className="flex items-start gap-2.5">
          <PartyPopper className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" aria-hidden />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <Link href={history} data-testid="notification-proof-main" className="text-sm font-bold text-stone-900 dark:text-stone-100 leading-tight after:absolute after:inset-0 after:rounded-xl">{n.title}</Link>
              {when}
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">{n.body}</p>
            <div className="relative z-10 mt-2 flex flex-wrap gap-2">
              <Link href={history} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[var(--ck-role-accent)] px-3 text-2xs font-bold text-white hover:brightness-110">
                See the proof <ArrowRight className="w-3 h-3" aria-hidden />
              </Link>
              {offerId && (
                <Link href={`/certificate?offerId=${offerId}&type=ngo_drive`} className="inline-flex min-h-8 items-center rounded-full border border-stone-300 bg-white px-3 text-2xs font-bold text-stone-700 hover:bg-stone-50 dark:border-zinc-600 dark:bg-zinc-900 dark:text-stone-200">
                  Certificate
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // whatsapp: someone wrote to our number (admins only). The event moves an already open WhatsApp page to its inbox.
  if (n.type === "whatsapp") {
    return (
      <div onClick={() => window.dispatchEvent(new Event("ck-open-whatsapp-inbox"))}>
        <NotifWrapper link={n.link} className="flex items-start gap-2.5 mx-1.5 mb-1 sm:mx-2 sm:mb-1.5 rounded-lg border-l-4 border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/25 pl-2.5 pr-3 py-2 hover:bg-emerald-50 transition-colors">
          <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" aria-hidden />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-bold text-stone-900 dark:text-stone-100 leading-tight">{n.title}</p>
              {when}
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">{n.body}</p>
          </div>
        </NotifWrapper>
      </div>
    );
  }

  // info — compact neutral row
  return (
    <NotifWrapper link={n.link} className="flex items-start gap-2.5 mx-1.5 mb-1 sm:mx-2 rounded-lg px-2.5 py-1.5 sm:px-3 sm:py-2 hover:bg-stone-50 dark:hover:bg-zinc-800/60 transition-colors">
      <Info className="w-3.5 h-3.5 text-stone-400 dark:text-stone-500 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-semibold text-stone-800 dark:text-stone-200 leading-tight">{n.title}</p>
          {when}
        </div>
        <p className="text-2xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">{n.body}</p>
        {isNgoFixLink(n.link) && (
          <span data-testid="notification-fix-now" className="inline-flex items-center gap-1 mt-1.5 text-2xs font-bold text-amber-900 bg-amber-100 dark:text-amber-100 dark:bg-amber-900/50 rounded-full px-2.5 py-1">
            Fix now <ArrowRight className="w-3 h-3" />
          </span>
        )}
      </div>
    </NotifWrapper>
  );
}

/** "Your NGO application has an update" after a correction request: its link opens the first flagged item. */
export function isNgoFixLink(link?: string | null): boolean {
  return !!link && link.startsWith("/profile/ngo-details?") && link.includes("fix=");
}

export function NotificationBell() {
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsPhone(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const { user } = useAuth();
  const { notifications, unread, markAllRead } = useNotifications();
  const whatsApp = notifications.find((n) => n.type === "whatsapp");
  useEffect(() => { if (whatsApp) soundForWhatsAppNotice(whatsApp); }, [whatsApp]);
  const [open, setOpen] = useState(false);
  const tilt = useTilt();
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    function handle(e: MouseEvent) {
      const t = e.target as Node;
      // The phone panel is portalled to <body>, outside ref: taps inside it are not "outside".
      const inPanel = (t as Element)?.closest?.('[data-testid="notification-panel"]');
      if (ref.current && !ref.current.contains(t) && !inPanel) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  // Don't show for unauthenticated users
  if (!user) return null;

  function toggle() {
    if (!open && unread > 0) markAllRead();
    setOpen(v => !v);
  }

  return (
    <div ref={ref} className="relative">
      {/* Bell trigger */}
      <LandingAttributes><button
        onClick={toggle}
        aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ""}`}
        className="glass-pill glass-3d relative flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full text-stone-700 dark:text-stone-300"
        {...tilt}
      >
        <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[16px] h-4 rounded-full bg-[var(--nav-badge-bg,var(--ck-role-accent))] text-[var(--nav-badge-text,#ffffff)] text-4xs font-black px-1 shadow-sm animate-pulse">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button></LandingAttributes>

      {/* Dropdown panel.
          On mobile it is centred on the screen rather than hung off the bell —
          anchoring to the bell meant the width had to be derived from the bell's
          own offset (header padding + gap + profile button), which was both
          fragile and easy to get wrong. Centring needs no such arithmetic.

          `fixed` here resolves against the sticky header, not the viewport,
          because the header sets backdrop-blur and backdrop-filter creates a
          containing block for fixed descendants. That is fine: the header is
          w-full at top-0, so its box and the viewport agree on both axes — and if
          the blur is ever removed, the result is identical.

          top-16 clears the 57px mobile header (px-6 py-3 around a 32px control,
          plus its 1px border). From sm: up it reverts to the original
          bell-anchored dropdown. */}
      {(() => {
        const panelEl = (
      <div
        data-testid="notification-panel"
        className={`fixed left-1/2 -translate-x-1/2 top-16 w-[calc(100vw-4rem)] max-w-[340px] sm:absolute sm:left-auto sm:translate-x-0 sm:right-0 sm:top-[calc(100%+10px)] sm:w-80 sm:max-w-none bg-white dark:bg-zinc-900 rounded-xl sm:rounded-2xl border border-[var(--nav-border,#e5e2d5)] dark:border-zinc-800 shadow-2xl shadow-stone-900/10 dark:shadow-zinc-950/40 z-[200] overflow-hidden transition-all duration-200 origin-top sm:origin-top-right ${
          open ? "scale-100 opacity-100 pointer-events-auto" : "scale-95 opacity-0 pointer-events-none"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2.5 sm:px-4 sm:py-3 border-b border-stone-100 dark:border-zinc-800">
          <p className="text-sm sm:text-sm font-extrabold text-stone-900 dark:text-stone-100"><LandingText>Notifications</LandingText></p>
          <button onClick={() => setOpen(false)} className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div data-lenis-prevent className="max-h-[55vh] sm:max-h-[360px] overflow-y-auto overscroll-contain py-1.5 sm:py-2">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 sm:py-10 px-4 text-center">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-stone-100 dark:bg-zinc-800 flex items-center justify-center mb-2.5 sm:mb-3">
                <Bell className="w-5 h-5 text-stone-300 dark:text-zinc-600" />
              </div>
              <p className="text-sm font-semibold text-stone-500 dark:text-stone-400"><LandingText>No notifications yet</LandingText></p>
              <p className="text-xs text-stone-400 dark:text-stone-500 mt-1"><LandingText>We&apos;ll let you know when something happens.</LandingText></p>
            </div>
          ) : (
            notifications.map(n => <NotifItem key={n.id} n={n} />)
          )}
        </div>

        {/* Footer */}
        {notifications.length > 0 && (
          <div className="border-t border-stone-100 dark:border-zinc-800 px-3 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between">
            <Link href="/dashboard" onClick={() => setOpen(false)} className="text-xs font-bold text-[var(--ck-role-accent)] hover:underline dark:text-[var(--ck-role-secondary)]"><LandingText>
              View dashboard
            </LandingText></Link>
            <button onClick={markAllRead} className="flex items-center gap-1 text-xs text-stone-400 hover:text-stone-600 transition-colors font-medium">
              <CheckCheck className="w-3.5 h-3.5" /><LandingText> Mark read
            </LandingText></button>
          </div>
        )}
      </div>
        );
        // Phones: rendered at the page level, so "centred on the screen" really is the screen.
        // Inside a floating/blurred header (NGO home) it centred on the header's box and spilled
        // off the left edge.
        return isPhone && typeof document !== "undefined" ? createPortal(panelEl, document.body) : panelEl;
      })()}
    </div>
  );
}
