"use client";

import { useEffect, useState } from "react";
import Link from "@/components/AppLink";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslations } from "next-intl";
import { NGO_DRIVE_FAQ_CATEGORY_KEY } from "@/features/ngo-drives/ngoDriveFaq";
import { FAQ_ITEMS, FAQ_LINKS, FAQ_TABS } from "./faqItems";
import { CursorGlowHero } from "@/components/CursorGlowHero";
import { Reveal } from "@/components/Reveal";
import { ArrowLeft, ArrowRight, Plus } from "lucide-react";

const TERRACOTTA = "#b04a15";

type FaqItem = { q: string; a: string; num: string; link?: { href: string; label: string } };

/** "Talk to us": beside the questions on wide screens, below them on small ones. */
function StillStuck() {
  return (
    <>
      <h2 className="text-2xl font-extrabold text-stone-900 dark:text-white">Still stuck?</h2>
      <p className="mt-1 mb-5 text-sm text-stone-600 dark:text-stone-400">
        Talk to a real person on our team — no chatbot in the way.
      </p>
      <Link
        href="/contact"
        className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full font-extrabold text-sm text-white shadow-md hover:opacity-90 active:scale-95 transition-all duration-200"
        style={{ background: TERRACOTTA }}
      >
        Contact us <ArrowRight className="w-4 h-4" />
      </Link>
    </>
  );
}

export function FaqPageClient() {
  const t = useTranslations("faq");
  const [activeCategory, setActiveCategory] = useState(0);
  // /faq?category=<tab id> opens that tab (e.g. the drive page links to
  // ?category=ngo-drives); no parameter, or ?category=all, opens "All".
  useEffect(() => {
    try {
      const id = new URLSearchParams(window.location.search).get("category");
      const i = FAQ_TABS.findIndex((tab) => tab.id === id);
      if (i > 0) setActiveCategory(i);
    } catch { /* no window */ }
  }, []);
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  // One list (faqItems.ts), tagged by tab. "All" shows every question; each
  // other tab filters by its category, numbered from 01 within the tab.
  const labels: Record<string, string> = {
    all: "All",
    "trust-safety": "Trust & Safety",
    "giving-receiving": "Giving & Receiving",
    "money-tracking": "Money & Tracking",
    "ngo-drives": t(NGO_DRIVE_FAQ_CATEGORY_KEY),
  };
  const categories: { label: string; items: FaqItem[] }[] = FAQ_TABS.map((tab) => ({
    label: labels[tab.id],
    items: FAQ_ITEMS
      .filter((item) => tab.category === null || item.category === tab.category)
      .map((item, i) => {
        const link = FAQ_LINKS[item.a];
        return { num: String(i + 1).padStart(2, "0"), q: t(item.q), a: t(item.a), ...(link ? { link: { href: link.href, label: t(link.label) } } : {}) };
      }),
  }));

  const activeItems = categories[activeCategory].items;

  function selectCategory(i: number) {
    setActiveCategory(i);
    setOpenIdx(0);
  }

  return (
    <div className="bg-[#faf8f5] dark:bg-zinc-950 min-h-screen">
      {/* ── Hero ── */}
      <CursorGlowHero>
        <div className="relative mx-auto max-w-7xl px-6 sm:px-10">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 relative before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] text-stone-400 hover:text-white text-xs font-semibold mb-8 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to home
          </Link>
          <div className="grid lg:grid-cols-[1fr_auto] items-end gap-8">
            <div>
              <p className="text-2xs font-black uppercase tracking-widest text-[#f0b97a] mb-3">
                Support
              </p>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.05]">
                Questions, answered directly.
              </h1>
            </div>
            <p className="text-sm text-stone-400 font-medium leading-relaxed max-w-xs lg:text-right lg:pb-1">
              No call centers, no scripts — just the real answers our team gives donors and donees every day.
            </p>
          </div>
        </div>
      </CursorGlowHero>

      {/* ── Category selector — sliding indicator, not pills-as-cards ── */}
      <div className="border-b border-[#e5e2d5]/60 dark:border-zinc-800">
        <div className="mx-auto max-w-7xl px-6 sm:px-10">
          <div className="relative flex gap-8 overflow-x-auto no-scrollbar">
            {categories.map((cat, i) => (
              <button
                key={cat.label}
                onClick={() => selectCategory(i)}
                className={`relative py-6 text-sm font-bold whitespace-nowrap transition-colors ${activeCategory === i
                    ? "text-stone-900 dark:text-white"
                    : "text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-300"
                  }`}
              >
                {cat.label}
                {activeCategory === i && (
                  <motion.span
                    layoutId="faq-cat-underline"
                    className="absolute left-0 right-0 -bottom-px h-[2px]"
                    style={{ background: TERRACOTTA }}
                    transition={{ type: "spring", stiffness: 400, damping: 32 }}
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Question list — numbered rows, grid-rows height animation, no cards ── */}
      <div className="mx-auto max-w-7xl px-6 sm:px-10 py-12 sm:py-16 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-24">
        {/* Same left edge as the hero (UI audit); the help card fills the right side on wide screens. */}
        <div className="min-w-0">
        {/* initial={false}: the first list is visible in the server HTML (it is
            the LCP text); only later tab switches fade in. */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeCategory}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            {activeItems.map((item, i) => {
              const isOpen = openIdx === i;
              return (
                <div key={item.q} className="border-b border-[#e5e2d5]/60 dark:border-zinc-800 first:border-t">
                  <button
                    onClick={() => setOpenIdx(isOpen ? null : i)}
                    className="w-full flex items-start gap-5 py-6 text-left group"
                    aria-expanded={isOpen}
                  >
                    <span
                      className={`text-xs font-black tabular-nums mt-1 shrink-0 transition-colors ${isOpen ? "" : "text-stone-600 dark:text-stone-400"}`}
                      style={{ fontFamily: "var(--font-roboto-mono)", color: isOpen ? TERRACOTTA : undefined }}
                    >
                      {item.num}
                    </span>
                    <span className={`flex-1 text-lg sm:text-xl font-extrabold leading-snug transition-colors ${isOpen ? "text-[#b04a15] dark:text-[#e07b3a]" : "text-stone-800 dark:text-stone-100 group-hover:text-stone-600 dark:group-hover:text-stone-300"}`}>
                      {item.q}
                    </span>
                    <motion.span
                      animate={{ rotate: isOpen ? 45 : 0 }}
                      transition={{ duration: 0.3, ease: "easeOut" }}
                      className="shrink-0 mt-1.5"
                    >
                      <Plus className={`w-4 h-4 ${isOpen ? "text-[#b04a15]" : "text-stone-400"}`} />
                    </motion.span>
                  </button>

                  {/* CSS-grid height trick — animates to auto-height without JS measurement */}
                  <div
                    className="grid transition-[grid-template-rows] duration-[400ms] ease-in-out"
                    style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
                  >
                    <div className="overflow-hidden">
                      <p className={`text-sm sm:text-base text-stone-500 dark:text-stone-400 leading-relaxed font-medium pl-[2.1rem] pr-8 ${item.link ? "pb-2" : "pb-6"}`}>
                        {item.a}
                      </p>
                      {item.link && (
                        <p className="pl-[2.1rem] pb-6 pr-8">
                          {/* Always in the HTML so search engines can follow it; not tabbable while the answer is closed. */}
                          <Link
                            href={item.link.href}
                            tabIndex={isOpen ? undefined : -1}
                            className="text-sm sm:text-base font-semibold text-[#b04a15] dark:text-orange-400 hover:underline"
                          >
                            {item.link.label} →
                          </Link>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>
        </div>
        <aside className="hidden lg:block">
          <div className="sticky top-28 rounded-2xl border border-[#e5e2d5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
            <StillStuck />
          </div>
        </aside>
      </div>

      {/* ── Closing CTA ── */}
      <Reveal className="lg:hidden border-t border-[#e5e2d5]/60 dark:border-zinc-800">
        <div className="px-6 sm:px-10 py-16">
          <StillStuck />
        </div>
      </Reveal>
    </div>
  );
}
