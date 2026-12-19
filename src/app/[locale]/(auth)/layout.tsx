"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AuthDotGrid } from "@/components/AuthDotGrid";
// Google sign-in no longer needs a provider: src/lib/lazyGoogleLogin.ts loads
// accounts.google.com/gsi/client only when the Google button is reached.

/* ── Shared auth shell for /login and /register ──────────────────────────────
   One persistent layout so the illustration panel is a single element that
   physically swaps sides (left ↔ right) via Framer Motion's `layout` reflow
   animation when the route toggles between the two pages, crossfading its
   own image/quote content mid-swap. The very first time a visitor lands in
   this route group (from anywhere else on the site) the panel additionally
   slides in from off-screen — that only happens on this layout's own mount,
   which Next.js preserves across /login ⇄ /register but re-triggers on a
   fresh entry from outside the group, so no extra tracking state is needed.
   The form-side card gets its own 3D tilt-and-rise entrance every time the
   route (and therefore its content) changes, via AnimatePresence keyed on
   the pathname. ── */

const PANEL_CONTENT: Record<"login" | "register", {
  image: string; quote: string; author: string;
}> = {
  login: {
    image: "/login-illustration.webp",
    quote: "The smallest act of kindness is worth more than the grandest intention.",
    author: "Oscar Wilde",
  },
  register: {
    image: "/signup-illustration.webp",
    quote: "No one has ever become poor by giving.",
    author: "Anne Frank",
  },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const variant: "login" | "register" = pathname?.startsWith("/register") ? "register" : "login";
  const content = PANEL_CONTENT[variant];
  const reduceMotion = useReducedMotion();
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1023px)");
    const sync = () => setCompact(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  return (
    /* pb reserves room for the floating mobile dock, which every other page that
       coexists with it already does (profile pb-28, HandoverHubShell pb-28).
       Without it this page ended just above the fold, so the footer was already
       on screen — and useNearFooter's 72px lookahead parked the dock (and made it
       inert) before the user had scrolled at all. --ck-bottom-chrome is the single
       source of truth for that height and is already 0 at lg:, where the dock is
       lg:hidden, so desktop needs no override. */
    <div data-ck-cancels-bottom-pad className="min-h-[calc(100svh-4rem)] -mb-[calc(var(--ck-bottom-chrome)+0.5rem)] flex flex-col lg:flex-row bg-[#faf8f5] dark:bg-zinc-950">
      {/* ── Illustration panel — one persistent element, reorders across the row ── */}
      <motion.div
        layout
        transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 140, damping: 22 }}
        initial={reduceMotion ? false : { x: "100%", opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        style={{
          order: variant === "register" ? 2 : 1,
          borderRight: variant === "register" ? "none" : "1px solid #2a1f14",
          borderLeft: variant === "register" ? "1px solid #2a1f14" : "none",
        }}
        className="hidden lg:flex lg:w-[40%] relative p-8 flex-col justify-between overflow-hidden bg-[#120c04] shrink-0"
      >
        <div className="relative z-10 flex items-center gap-2 mb-8">
          <span className="text-3xs font-black uppercase tracking-widest text-[#f0b97a] bg-[#b04a15]/25 border border-[#b04a15]/40 rounded-full px-3 py-1">
            Verified In-Kind
          </span>
        </div>

        {/* mode="wait": the outgoing and incoming quote share one place, so they
            must not overlap mid-crossfade. */}
        <AnimatePresence mode="wait">
          <motion.div
            key={variant}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            // Between the logo heart and the people in the drawing, so the words
            // never cover a face (UI audit). Both drawings share that gap.
            className="absolute inset-x-8 top-[29%] z-10 flex h-[19%] items-center"
          >
            <blockquote className="space-y-3">
              <p className="text-white text-2xl font-extrabold leading-tight tracking-tight font-serif">
                &ldquo;{content.quote}&rdquo;
              </p>
              <footer className="flex items-center gap-2">
                <span className="block h-px w-8 bg-[#e07b3a]" />
                <cite className="text-[#f0b97a] text-sm not-italic font-bold">{content.author}</cite>
              </footer>
            </blockquote>
          </motion.div>
        </AnimatePresence>

        {/* Illustration — crossfades to the other variant's image mid-swap */}
        <div className="absolute inset-0 pointer-events-none">
          <AnimatePresence mode="sync">
            <motion.div
              key={content.image}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.45 }}
              className="absolute inset-0"
            >
              <Image src={content.image} alt="" fill className="object-cover" sizes="(min-width: 1024px) 50vw, 1px" />
            </motion.div>
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-t from-[#120c04] via-transparent to-[#120c04]" />
        </div>

        <div className="relative z-10 text-3xs font-bold text-white/30 uppercase tracking-widest">
          CauseKind India &middot; 2026
        </div>
      </motion.div>

      {/* ── Form panel — the page's own content, 3D tilt-and-rise on every entry ──
          layout="position", NOT layout: this panel's height changes between routes
          (the register card is taller than login's), and a full layout projection
          animates height by writing inline sizing. Navigating login → register →
          login fast enough to interrupt that animation left the stale height
          behind — the panel stayed register-tall, so justify-between stopped
          reaching the bottom and a block of empty dot-grid appeared under the
          footer. Position-only never projects size, so there is nothing to
          strand. The panel still reorders; only the size animation is dropped,
          and on mobile the illustration panel is hidden so nothing reorders at
          all there. */}
      <motion.div
        layout={compact ? false : "position"}
        transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 140, damping: 22 }}
        style={{ order: variant === "register" ? 1 : 2 }}
        className="flex flex-1 min-w-0 flex-col justify-between bg-[#faf8f5] dark:bg-zinc-950 px-4 pt-5 pb-[calc(var(--ck-bottom-chrome)+1.25rem)] sm:px-6 sm:pt-8 sm:pb-[calc(var(--ck-bottom-chrome)+2rem)] lg:px-12 lg:pb-8 overflow-y-auto relative overflow-hidden"
      >
        {/* Interactive dot-grid — subtle texture behind the form card */}
        <AuthDotGrid />

        {/* Breathing warmth glows representing community light & hope */}
        <div className="absolute top-10 right-10 w-80 h-80 rounded-full bg-[#b04a15]/12 blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 left-10 w-80 h-80 rounded-full bg-[#1e3a60]/10 blur-3xl pointer-events-none" />

        <div />

        <div className="w-full mx-auto relative z-10" style={{ perspective: 1400 }}>
          {compact ? children : <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              initial={compact || reduceMotion
                ? false
                : { opacity: 0, y: 36, rotateX: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
              exit={compact || reduceMotion
                ? { opacity: 1 }
                : { opacity: 0, y: -18, rotateX: 8, scale: 0.98 }}
              transition={{ duration: compact || reduceMotion ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformStyle: "preserve-3d" }}
            >
              {children}
            </motion.div>
          </AnimatePresence>}
        </div>

        <p className="mt-5 sm:mt-8 text-center text-xs text-stone-400 dark:text-zinc-600">
          &copy; 2026 CauseKind
        </p>
      </motion.div>
    </div>
  );
}
