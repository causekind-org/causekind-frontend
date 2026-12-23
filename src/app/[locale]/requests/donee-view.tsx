"use client";

import { serverDate } from "@/lib/serverTime";
import { useEffect, useState } from "react";
import Link from "@/components/AppLink";
import { NewRequestLink } from "@/components/NewRequestLink";
import {
  Stethoscope, BookOpen, Sprout, Users, Home, Package,
  MapPin, ChevronDown, ArrowRight, Plus, ShieldCheck,
  Loader2, Heart, Handshake, AlertTriangle,
  Armchair, Shirt, Smartphone, Dumbbell,
} from "lucide-react";
import { getItemRequests, getMyItemRequests, type ItemRequest } from "@/lib/api";
import { Reveal } from "@/components/Reveal";
import { Badge } from "@/components/ui/badge";
import { TranslatedText } from "@/hooks/useDynamicTranslation";
import { ALL_REQUEST_CATEGORIES as CATEGORIES } from "@/lib/categoryVisuals";

import { UiText, useUiText } from "@/components/UiText";
import { useTranslations } from "next-intl";
import { CategoryName } from "@/components/CategoryName";
// ── Constants ─────────────────────────────────────────────────────────────────

const CAT_ICON: Record<string, React.ElementType> = {
  "Medical aid": Stethoscope,
  "Education":   BookOpen,
  "Livelihood":  Sprout,
  "Relief":      Users,
  "Household":   Home,
  "Furniture":   Armchair,
  "Clothing":    Shirt,
  "Electronics": Smartphone,
  "Sports":      Dumbbell,
};

const CAT_GRADIENT: Record<string, string> = {
  "Medical aid": "from-[#0369a1] via-[#0c4a6e] to-[#1e3a60]",
  "Education":   "from-[#b45309] via-[#92400e] to-[#78350f]",
  "Livelihood":  "from-[#065f46] via-[#047857] to-[#064e3b]",
  "Relief":      "from-[#5b21b6] via-[#4c1d95] to-[#3b1582]",
  "Household":   "from-[#9f1239] via-[#881337] to-[#720e30]",
  "Furniture":   "from-[#4338ca] via-[#3730a3] to-[#312e81]",
  "Clothing":    "from-[#0f766e] via-[#115e59] to-[#134e4a]",
  "Electronics": "from-[#c2410c] via-[#9a3412] to-[#7c2d12]",
  "Sports":      "from-[#0e7490] via-[#155e75] to-[#164e63]",
};

const CAT_SHADOW: Record<string, string> = {
  "Medical aid": "hover:shadow-sky-600/30",
  "Education":   "hover:shadow-amber-600/30",
  "Livelihood":  "hover:shadow-emerald-600/30",
  "Relief":      "hover:shadow-violet-600/30",
  "Household":   "hover:shadow-rose-600/30",
  "Furniture":   "hover:shadow-indigo-600/30",
  "Clothing":    "hover:shadow-teal-600/30",
  "Electronics": "hover:shadow-orange-600/30",
  "Sports":      "hover:shadow-cyan-600/30",
};

/** Translated status badge (labels shown; status values unchanged). */
function useStatusBadge() {
  const ui = useUiText();
  return (status: string) => {
    const base = getStatusBadge(status);
    const label = ({
      PENDING_VERIFICATION: ui("Under Review", "request status"), VERIFIED_PRIVATE_MATCHING: ui("Finding a donor", "request status"),
      POTENTIAL_MATCH_FOUND: ui("Finding a donor", "request status"), AWAITING_MATCH_APPROVAL: ui("Approval Pending", "request status"),
      PUBLIC_REQUEST: ui("Visible to donors", "request status"), FULFILMENT_IN_PROGRESS: ui("In Progress", "request status"),
      FULFILLED: ui("Received ✓", "request status"), REJECTED: ui("Rejected", "request status"), EXPIRED: ui("Expired", "request status"),
    } as Record<string, string>)[status] ?? base.label;
    return { ...base, label };
  };
}

function getStatusBadge(status: string) {
  const map: Record<string, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
    PENDING_VERIFICATION:      { label: "Under Review",    variant: "outline"      },
    VERIFIED_PRIVATE_MATCHING: { label: "Finding a donor", variant: "secondary"    },
    POTENTIAL_MATCH_FOUND:     { label: "Finding a donor", variant: "secondary"    },
    AWAITING_MATCH_APPROVAL:   { label: "Approval Pending",variant: "secondary"    },
    PUBLIC_REQUEST:            { label: "Visible to donors", variant: "default"    },
    FULFILMENT_IN_PROGRESS:    { label: "In Progress",     variant: "secondary"    },
    FULFILLED:                 { label: "Received ✓",      variant: "default"      },
    REJECTED:                  { label: "Rejected",        variant: "destructive"  },
    EXPIRED:                   { label: "Expired",         variant: "outline"      },
  };
  return map[status] ?? { label: status, variant: "outline" as const };
}

// ── Noise SVG texture (inline, generates "AI-image" feel on category cards) ──

const NOISE_BG = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.75' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")";

// ── Hero ──────────────────────────────────────────────────────────────────────

// Per-category tint for the hero's floating cards (dark hero needs its own
// light-on-dark palette — CAT_GRADIENT below is for the light category grid).
const HERO_TINT: Record<string, { bg: string; ic: string }> = {
  "Medical aid": { bg: "bg-sky-500/20",     ic: "text-sky-400"     },
  "Education":   { bg: "bg-amber-500/15",   ic: "text-amber-400"   },
  "Livelihood":  { bg: "bg-emerald-500/15", ic: "text-emerald-400" },
  "Relief":      { bg: "bg-violet-500/15",  ic: "text-violet-400"  },
  "Household":   { bg: "bg-rose-500/15",    ic: "text-rose-400"    },
  "Furniture":   { bg: "bg-indigo-500/15",  ic: "text-indigo-400"  },
  "Clothing":    { bg: "bg-teal-500/15",    ic: "text-teal-400"    },
  "Electronics": { bg: "bg-orange-500/15",  ic: "text-orange-400"  },
  "Sports":      { bg: "bg-cyan-500/15",    ic: "text-cyan-400"    },
};

const INACTIVE_STATUSES = ["FULFILLED", "REJECTED", "EXPIRED"];

// Status pill styling for the hero's primary card (dark-surface variant of getStatusBadge)
function heroStatusPill(status: string, label: string): { label: string; cls: string; dot: string; pulse: boolean } {
  if (status === "FULFILLED")
    return { label, cls: "bg-emerald-500/15 border-emerald-400/25 text-emerald-400", dot: "bg-emerald-400", pulse: false };
  if (status === "REJECTED" || status === "EXPIRED")
    return { label, cls: "bg-red-500/15 border-red-400/25 text-red-400", dot: "bg-red-400", pulse: false };
  if (status === "PENDING_VERIFICATION")
    return { label, cls: "bg-amber-500/15 border-amber-400/25 text-amber-400", dot: "bg-amber-400", pulse: true };
  return { label, cls: "bg-emerald-500/15 border-emerald-400/25 text-emerald-400", dot: "bg-emerald-400", pulse: true };
}

function byNewest(a: ItemRequest, b: ItemRequest) {
  return serverDate(b.createdAt).getTime() - serverDate(a.createdAt).getTime();
}

function DoneeHero({ myRequests, publicRequests }: { myRequests: ItemRequest[]; publicRequests: ItemRequest[] }) {
  const rt = useTranslations("requestsArea");
  const ui = useUiText();
  const statusBadge = useStatusBadge();
  const [mouse, setMouse] = useState({ x: 50, y: 45 });
  const [active, setActive] = useState(false);

  const myRequestCount = myRequests.length;

  // Cards show real data: the donee's own requests first; for visitors with none,
  // recent public requests from the community board; the static example only when
  // the platform has nothing at all to show.
  const source = [...(myRequestCount > 0 ? myRequests : publicRequests)].sort(byNewest);
  const primary = source.find((r) => !INACTIVE_STATUSES.includes(r.status)) ?? source[0];
  const secondary =
    source.find((r) => r.id !== primary?.id && r.status === "FULFILLED") ??
    source.find((r) => r.id !== primary?.id);

  const primaryTint = primary ? (HERO_TINT[primary.category] ?? { bg: "bg-white/10", ic: "text-white/70" }) : null;
  const PrimaryIcon = primary ? (CAT_ICON[primary.category] ?? Package) : Package;
  const primaryPill = primary ? heroStatusPill(primary.status, statusBadge(primary.status).label) : null;
  const secondaryTint = secondary ? (HERO_TINT[secondary.category] ?? { bg: "bg-white/10", ic: "text-white/70" }) : null;
  const SecondaryIcon = secondary ? (CAT_ICON[secondary.category] ?? Package) : BookOpen;

  return (
    <div
      onMouseMove={e => {
        const r = e.currentTarget.getBoundingClientRect();
        setMouse({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
      }}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      className="relative w-full min-h-[500px] sm:min-h-[540px] overflow-hidden select-none"
      style={{ background: "linear-gradient(135deg, #060c18 0%, #0d1e36 42%, #16103a 72%, #070f1e 100%)" }}
    >
      {/* Mesh-gradient overlay — gives "generated art" depth */}
      <div className="absolute inset-0 pointer-events-none" style={{
        background: "radial-gradient(ellipse at 20% 55%, rgba(30,58,96,0.6) 0%, transparent 52%), radial-gradient(ellipse at 78% 18%, rgba(91,33,182,0.22) 0%, transparent 45%), radial-gradient(ellipse at 55% 82%, rgba(6,95,70,0.18) 0%, transparent 40%)"
      }} />

      {/* Mouse warm glow */}
      <div className="absolute inset-0 pointer-events-none transition-all duration-300 ease-out" style={{
        background: `radial-gradient(ellipse at ${mouse.x}% ${mouse.y}%, rgba(240,185,122,${active ? 0.13 : 0.06}) 0%, transparent 52%)`
      }} />

      {/* Dot-grid texture */}
      <div className="absolute inset-0 bg-grid-pattern opacity-[0.09] pointer-events-none" />

      {/* Decorative rings */}
      <div className="absolute -top-28 right-[12%] w-[520px] h-[520px] rounded-full border border-[#1e3a60]/18 animate-blob-a pointer-events-none" />
      <div className="absolute -bottom-20 -left-16 w-80 h-80 rounded-full border border-[#5b21b6]/12 animate-blob-b pointer-events-none" />

      {/* Floating ambient dots */}
      <div className="absolute top-[18%] left-[7%]  w-2   h-2   rounded-full bg-[var(--ck-role-highlight)]/22  animate-float-shape-1 pointer-events-none" />
      <div className="absolute top-[64%] right-[9%] w-1.5 h-1.5 rounded-full bg-sky-400/28    animate-float-shape-3 pointer-events-none" />
      <div className="absolute top-[42%] left-[46%] w-1   h-1   rounded-full bg-violet-400/32 animate-float-shape-2 pointer-events-none" />
      <div className="absolute bottom-[24%] right-[34%] w-1.5 h-1.5 rounded-full bg-emerald-400/22 animate-float-shape-4 pointer-events-none" />
      <div className="absolute top-[28%] right-[26%] w-1 h-1 rounded-full bg-white/18 animate-float-shape-5 pointer-events-none" />

      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-9 sm:py-16 lg:py-22">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-14 items-center">

          {/* ── LEFT: Copy ── */}
          <div className="space-y-7">
            {/* Live badge */}
            <div className="inline-flex items-center gap-2.5 bg-[#1e3a60]/40 border border-[#4a7fba]/30 rounded-full px-4 py-1.5 anim-up anim-d1">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--ck-role-highlight)] opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--ck-role-highlight)]" />
              </span>
              <span className="text-[var(--ck-role-highlight)] text-3xs font-black uppercase tracking-widest"><UiText>Donee Portal</UiText></span>
            </div>

            {/* Headline */}
            <h1
              className="text-white text-2xl sm:text-5xl lg:text-[3.6rem] font-extrabold leading-[1.04] tracking-tight anim-up anim-d2"
            >
              <UiText>Tell us what</UiText><br />
              <span style={{
                background: "linear-gradient(90deg, var(--ck-role-highlight) 0%, var(--ck-role-secondary) 48%, var(--ck-role-highlight) 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}>
                <UiText>you need.</UiText>
              </span>
            </h1>

            {/* Subtitle */}
            <p className="text-white/58 text-sm sm:text-base leading-relaxed max-w-lg anim-up anim-d3">
              <UiText>Post a request for any physical item — books, clothes, wheelchair, medical equipment. We match you with a verified local donor within 10 km. No fees, no delays.</UiText>
            </p>

            {/* CTA row */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 anim-up anim-d4">
              <NewRequestLink href="/requests/new">
                <button className="flex items-center gap-2.5 bg-[var(--ck-role-highlight)] hover:bg-[#e0a96a] active:scale-[0.97] text-stone-950 font-extrabold px-4 sm:px-7 py-2.5 sm:py-3.5 rounded-xl sm:rounded-2xl text-sm sm:text-sm transition-all shadow-xl shadow-[var(--ck-role-highlight)]/20 btn-shine">
                  <Plus className="w-4 h-4" />
                  <UiText>Post a Need</UiText>
                </button>
              </NewRequestLink>
              {myRequestCount > 0 && (
                <a href="#my-requests" className="flex items-center gap-2 text-white/55 hover:text-white text-sm sm:text-sm font-bold transition-colors">
                  {rt("myRequests", { count: myRequestCount })}
                  <ChevronDown className="w-4 h-4" />
                </a>
              )}
            </div>

            {/* Trust pills */}
            <div className="flex flex-wrap gap-2.5 sm:gap-3 anim-up anim-d5">
              {[
                { icon: ShieldCheck, text: ui("Admin verified"), c: "text-emerald-400" },
                { icon: MapPin,      text: ui("10 km radius"),   c: "text-[var(--ck-role-highlight)]"  },
                { icon: Heart,       text: ui("Zero fees"),       c: "text-rose-400"   },
              ].map(({ icon: Icon, text, c }) => (
                <div key={text} className="flex items-center gap-1.5 bg-white/6 border border-white/10 rounded-full px-2.5 sm:px-3 py-1.5 text-2xs font-bold text-white/65">
                  <Icon className={`w-3.5 h-3.5 ${c}`} />
                  {text}
                </div>
              ))}
            </div>
          </div>

          {/* ── RIGHT: Floating request cards (live data) ── */}
          <div className="hidden lg:flex flex-col gap-2.5 sm:gap-3 items-end">

            {/* Primary card — the donee's latest active request (or a recent community one) */}
            {primary && primaryTint && primaryPill ? (
              <div className="float-card w-[296px] relative">
                <div className="bg-white/8 backdrop-blur-md border border-white/15 rounded-2xl sm:rounded-3xl p-2.5 sm:p-5 shadow-2xl">
                  <div className="flex items-center gap-2.5 sm:gap-3 mb-3">
                    <div className={`w-9 h-9 rounded-xl ${primaryTint.bg} flex items-center justify-center shrink-0`}>
                      <PrimaryIcon className={`w-4.5 h-4.5 ${primaryTint.ic}`} />
                    </div>
                    <div className="min-w-0">
                      <p className={`${primaryTint.ic} text-3xs font-black uppercase tracking-wider truncate`}><CategoryName id={primary.category} /></p>
                      <p className="text-white/35 text-3xs truncate">{rt("cityQtyNeeded", { city: primary.city ?? "", quantity: primary.quantity })}</p>
                    </div>
                  </div>
                  <p className="text-white font-extrabold text-sm sm:text-sm leading-snug mb-3 line-clamp-2">
                    {primary.title}
                  </p>
                  <div className={`inline-flex items-center gap-2 border rounded-full px-2.5 sm:px-3 py-1.5 ${primaryPill.cls}`}>
                    <span className="relative flex h-2 w-2 shrink-0">
                      {primaryPill.pulse && (
                        <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${primaryPill.dot} opacity-70`} />
                      )}
                      <span className={`relative inline-flex h-2 w-2 rounded-full ${primaryPill.dot}`} />
                    </span>
                    <span className="text-3xs font-black">{primaryPill.label}</span>
                  </div>
                </div>
                {/* Shadow card behind */}
                <div className="absolute -bottom-2.5 -right-2.5 w-full h-full bg-white/4 border border-white/8 rounded-2xl sm:rounded-3xl -z-10 rotate-2" />
              </div>
            ) : (
              /* Static example — only when there is no request data at all */
              <div className="float-card w-[296px] relative">
                <div className="bg-white/8 backdrop-blur-md border border-white/15 rounded-2xl sm:rounded-3xl p-2.5 sm:p-5 shadow-2xl">
                  <div className="flex items-center gap-2.5 sm:gap-3 mb-3">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/20 flex items-center justify-center shrink-0">
                      <Stethoscope className="w-4.5 h-4.5 text-sky-400" />
                    </div>
                    <div>
                      <p className="text-sky-400 text-3xs font-black uppercase tracking-wider"><UiText>Medical help</UiText></p>
                      <p className="text-white/35 text-3xs"><UiText>Example request</UiText></p>
                    </div>
                  </div>
                  <p className="text-white font-extrabold text-sm sm:text-sm leading-snug mb-3">
                    <UiText>Wheelchair for elderly mother</UiText>
                  </p>
                  <div className="inline-flex items-center gap-2 bg-emerald-500/15 border border-emerald-400/25 rounded-full px-2.5 sm:px-3 py-1.5">
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                    </span>
                    <span className="text-emerald-400 text-3xs font-black"><UiText>Matching in progress…</UiText></span>
                  </div>
                </div>
                <div className="absolute -bottom-2.5 -right-2.5 w-full h-full bg-white/4 border border-white/8 rounded-2xl sm:rounded-3xl -z-10 rotate-2" />
              </div>
            )}

            {/* Secondary mini card — prefers a fulfilled request as social proof */}
            {secondary && secondaryTint && (
              <div
                className="w-[256px] bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl sm:rounded-2xl p-2.5 sm:p-4"
                style={{ animation: "need-board-float 6s ease-in-out 1.4s infinite" }}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl ${secondaryTint.bg} flex items-center justify-center shrink-0`}>
                    <SecondaryIcon className={`w-4 h-4 ${secondaryTint.ic}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-white/80 text-xs font-extrabold leading-tight truncate">{secondary.title}</p>
                    <p className="text-white/30 text-3xs truncate">{secondary.city} · {statusBadge(secondary.status).label}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}

// ── How It Works ─────────────────────────────────────────────────────────────

function HowItWorksSection() {
  const ui = useUiText();
  const steps = [
    {
      icon: Plus,
      title: ui("Post your need"),
      desc: ui("Choose a category, describe what you need, add a photo. Takes under 2 minutes."),
      bg: "bg-[#1e3a60]/10 dark:bg-[#1e3a60]/20",
      ic: "text-[#4a7fba] dark:text-blue-400",
      dot: "bg-[#1e3a60]",
    },
    {
      icon: ShieldCheck,
      title: ui("Admin verifies"),
      desc: ui("Our team reviews every request within 24–48 hours before it goes live."),
      bg: "bg-amber-50 dark:bg-amber-950/20",
      ic: "text-amber-600 dark:text-amber-400",
      dot: "bg-amber-500",
    },
    {
      icon: Handshake,
      title: ui("We find a match"),
      desc: ui("Our system matches you with a verified donor within 10 km who has what you need."),
      bg: "bg-violet-50 dark:bg-violet-950/20",
      ic: "text-violet-600 dark:text-violet-400",
      dot: "bg-violet-500",
    },
    {
      icon: Heart,
      title: ui("Direct handover"),
      desc: ui("Receive the item directly — safe, verified, no middlemen, no shipping fees."),
      bg: "bg-emerald-50 dark:bg-emerald-950/20",
      ic: "text-emerald-600 dark:text-emerald-400",
      dot: "bg-emerald-500",
    },
  ];

  return (
    <div className="bg-white dark:bg-zinc-900 border-b border-stone-100 dark:border-zinc-800">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-14">
        <Reveal>
          <div className="text-center mb-12">
            <span className="text-2xs font-black uppercase tracking-widest text-[#1e3a60] dark:text-blue-400 mb-2 block"><UiText>Simple Process</UiText></span>
            <h2 className="text-lg sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-white">
              <UiText>How receiving works</UiText>
            </h2>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 relative">
          {/* Desktop connector line */}
          <div className="hidden lg:block absolute top-7 left-[12.5%] right-[12.5%] h-px bg-gradient-to-r from-[#1e3a60]/20 via-violet-300/30 to-emerald-300/30 pointer-events-none" />

          {steps.map(({ icon: Icon, title, desc, bg, ic, dot }, i) => (
            <Reveal key={title} delay={i * 90}>
              <div className="relative flex lg:flex-col items-start lg:items-center gap-2.5 sm:gap-4 text-left lg:text-center">
                <div className={`relative w-11 sm:w-14 h-11 sm:h-14 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${bg}`}>
                  <Icon className={`w-6 h-6 ${ic}`} />
                  <div className={`absolute -top-2 -right-2 w-5 h-5 rounded-full ${dot} flex items-center justify-center text-4xs font-black text-white shadow-sm`}>
                    {i + 1}
                  </div>
                </div>
                <div>
                  <h3 className="font-extrabold text-stone-900 dark:text-white text-sm sm:text-sm mb-1.5">{title}</h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed font-medium">{desc}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Category Starter Grid ─────────────────────────────────────────────────────

function CategoryStarterSection({ catCounts }: { catCounts: Record<string, number> }) {
  const rt = useTranslations("requestsArea");
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-14">
      <Reveal>
        <div className="mb-5 sm:mb-10">
          <span className="text-2xs font-black uppercase tracking-widest text-[#1e3a60] dark:text-blue-400 mb-2 block"><UiText>Quick Start</UiText></span>
          <h2 className="text-lg sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-white">
            <UiText>What do you need?</UiText>
          </h2>
          <p className="text-sm sm:text-sm text-stone-500 dark:text-stone-400 mt-2 font-medium max-w-md">
            <UiText>Pick a category and we&apos;ll pre-fill your request form — takes under 2 minutes.</UiText>
          </p>
        </div>
      </Reveal>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
        {CATEGORIES.map((cat, i) => {
          const Icon     = CAT_ICON[cat] ?? Package;
          const gradient = CAT_GRADIENT[cat];
          const shadow   = CAT_SHADOW[cat];
          const count    = catCounts[cat] ?? 0;

          return (
            <Reveal key={cat} delay={i * 75}>
              <NewRequestLink prefetch={false} href={`/requests/new?category=${encodeURIComponent(cat)}`}>
                <div className={`group relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br ${gradient}
                                h-[102px] sm:h-44 flex flex-col justify-between p-2 sm:p-5 cursor-pointer
                                hover:-translate-y-2 hover:shadow-xl ${shadow}
                                transition-all duration-300`}
                >
                  {/* Noise overlay for "generated" texture */}
                  <div
                    className="absolute inset-0 opacity-[0.12] mix-blend-overlay pointer-events-none"
                    style={{ backgroundImage: NOISE_BG, backgroundSize: "200px" }}
                  />

                  {/* Soft glow orb */}
                  <div className="absolute -bottom-10 -right-10 w-32 h-32 rounded-full bg-white/10 blur-2xl pointer-events-none group-hover:scale-150 transition-transform duration-500" />

                  {/* Request count */}
                  <div className="relative z-10 self-end">
                    {count > 0 && (
                      <span className="bg-white/15 backdrop-blur text-white text-4xs sm:text-3xs font-black px-1.5 py-0 sm:px-2.5 sm:py-1 rounded-full border border-white/20">
                        {rt("activeCount", { count })}
                      </span>
                    )}
                  </div>

                  {/* Icon + name + arrow */}
                  <div className="relative z-10 space-y-1 sm:space-y-2.5">
                    <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-white/15 flex items-center justify-center group-hover:scale-110 transition-transform duration-200">
                      <Icon className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-white" />
                    </div>
                    <div>
                      <p className="text-white font-extrabold text-sm sm:text-sm leading-tight"><CategoryName id={cat} /></p>
                      <div className="flex items-center gap-1 mt-0.5 sm:mt-1 text-white/55 text-4xs sm:text-3xs font-bold group-hover:text-white/90 transition-colors">
                        <UiText>Request this</UiText> <ArrowRight className="w-2.5 h-2.5 sm:w-3 sm:h-3 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </div>
                  </div>
                </div>
              </NewRequestLink>
            </Reveal>
          );
        })}
      </div>
    </div>
  );
}

// ── My Requests ───────────────────────────────────────────────────────────────

function MyRequestsSection({ requests }: { requests: ItemRequest[] }) {
  const rt = useTranslations("requestsArea");
  const statusBadge = useStatusBadge();
  if (requests.length === 0) return null;

  return (
    <div id="my-requests" className="bg-white dark:bg-zinc-900 border-y border-stone-100 dark:border-zinc-800">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-14">
        <Reveal>
          <div className="flex items-center justify-between mb-4 sm:mb-8">
            <div>
              <span className="text-3xs sm:text-2xs font-black uppercase tracking-widest text-[#1e3a60] dark:text-blue-400 mb-0.5 sm:mb-1 block"><UiText>Tracking</UiText></span>
              <h2 className="text-base sm:text-2xl font-extrabold text-stone-900 dark:text-white">
                <UiText>Your Requests</UiText>
                <span className="ml-2 sm:ml-3 text-sm sm:text-base font-semibold text-stone-400">({requests.length})</span>
              </h2>
            </div>
            <NewRequestLink href="/requests/new">
              <button className="flex items-center gap-1.5 sm:gap-2 bg-[#1e3a60] hover:bg-[#162d4a] text-white font-bold px-2.5 py-2 sm:px-5 sm:py-2.5 rounded-lg sm:rounded-xl text-2xs sm:text-xs transition-all shadow-sm">
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> <UiText>New Need</UiText>
              </button>
            </NewRequestLink>
          </div>
        </Reveal>

        <div className="space-y-2 sm:space-y-3">
          {requests.map((r, i) => {
            const sb   = statusBadge(r.status);
            const Icon = CAT_ICON[r.category] ?? Package;
            const grad = CAT_GRADIENT[r.category] ?? CAT_GRADIENT["Medical aid"];

            return (
              <Reveal key={r.id} delay={i * 50}>
                <div className="group flex items-center gap-2.5 sm:gap-4 bg-stone-50 dark:bg-zinc-800/50 hover:bg-stone-100 dark:hover:bg-zinc-800 rounded-xl sm:rounded-2xl p-2.5 sm:p-4 transition-all border border-stone-100 dark:border-zinc-700/50">
                  <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-gradient-to-br ${grad} flex items-center justify-center shrink-0`}>
                    <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm sm:text-sm text-stone-900 dark:text-stone-100 truncate group-hover:text-[#1e3a60] dark:group-hover:text-blue-400 transition-colors">
                      <TranslatedText text={r.title} />
                    </p>
                    <div className="flex items-center gap-1.5 sm:gap-2 text-3xs sm:text-2xs text-stone-400 mt-0.5 flex-wrap">
                      <span><CategoryName id={r.category} /></span>
                      <span>·</span>
                      <span>{rt("qty", { quantity: r.quantity })}</span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <TranslatedText text={r.city} />
                      </span>
                    </div>
                  </div>
                  <Badge variant={sb.variant} className="text-4xs sm:text-3xs px-1.5 sm:px-2.5 shrink-0 whitespace-nowrap">
                    {sb.label}
                  </Badge>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Community Board ───────────────────────────────────────────────────────────

function CommunityBoardSection({ requests }: { requests: ItemRequest[] }) {
  const rt = useTranslations("requestsArea");
  const ui = useUiText();
  const preview = requests.slice(0, 6);
  if (preview.length === 0) return null;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-14">
      <Reveal>
        <div className="mb-5 sm:mb-10">
          <span className="text-3xs sm:text-2xs font-black uppercase tracking-widest text-[#1e3a60] dark:text-blue-400 mb-1 sm:mb-2 block"><UiText>Community</UiText></span>
          <h2 className="text-base sm:text-3xl font-extrabold text-stone-900 dark:text-white">
            <UiText>Others are requesting too</UiText>
          </h2>
          <p className="text-sm sm:text-sm text-stone-500 dark:text-stone-400 mt-1 sm:mt-2 font-medium leading-snug">
            <UiText>Browse what your community needs — and add yours.</UiText>
          </p>
        </div>
      </Reveal>

      <div className="grid gap-2.5 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {preview.map((r, i) => {
          const Icon = CAT_ICON[r.category] ?? Package;
          const grad = CAT_GRADIENT[r.category] ?? CAT_GRADIENT["Medical aid"];

          return (
            <Reveal key={r.id} delay={i * 65}>
              <div className="group flex items-start gap-2.5 sm:gap-4 bg-white dark:bg-zinc-900 rounded-xl sm:rounded-2xl p-2.5 sm:p-4 border border-stone-100 dark:border-zinc-800 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
                <div className={`w-8 h-8 sm:w-11 sm:h-11 rounded-lg sm:rounded-xl bg-gradient-to-br ${grad} flex items-center justify-center shrink-0`}>
                  <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-extrabold text-sm sm:text-sm text-stone-900 dark:text-stone-100 leading-snug line-clamp-2 mb-1">
                    <TranslatedText text={r.title} />
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-3xs text-stone-400">
                    <span className="font-bold">{rt("qtyNeeded", { quantity: r.quantity })}</span>
                    <span>·</span>
                    <span className="flex items-center gap-1"><MapPin className="w-2.5 h-2.5" /><TranslatedText text={r.city} /></span>
                    {(r.urgency === "CRITICAL" || r.urgency === "HIGH") && (
                      <>
                        <span>·</span>
                        <span className={`font-bold flex items-center gap-0.5 ${r.urgency === "CRITICAL" ? "text-red-500" : "text-amber-500"}`}>
                          <AlertTriangle className="w-2.5 h-2.5" />
                          {r.urgency === "CRITICAL" ? ui("Urgent") : ui("High")}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </Reveal>
          );
        })}
      </div>

      <Reveal delay={420}>
        <div className="mt-7 sm:mt-12 text-center">
          <p className="text-stone-500 dark:text-stone-400 text-sm sm:text-sm mb-3 sm:mb-5"><UiText>Don&apos;t see what you need? Post your own.</UiText></p>
          <NewRequestLink href="/requests/new">
            <button className="inline-flex items-center gap-2 sm:gap-2.5 bg-[#1e3a60] hover:bg-[#162d4a] text-white font-extrabold px-4 py-2.5 sm:px-8 sm:py-3.5 rounded-xl sm:rounded-2xl text-sm sm:text-sm transition-all shadow-lg shadow-blue-900/20 btn-shine">
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <UiText>Post What You Need</UiText>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </NewRequestLink>
        </div>
      </Reveal>
    </div>
  );
}

// ── Exported main component ───────────────────────────────────────────────────

export function DoneeRequestsPage() {
  const [allRequests, setAllRequests] = useState<ItemRequest[]>([]);
  const [myRequests,  setMyRequests]  = useState<ItemRequest[]>([]);
  const [loading,     setLoading]     = useState(true);

  useEffect(() => {
    Promise.all([
      getItemRequests().then(setAllRequests).catch(() => {}),
      getMyItemRequests().then(setMyRequests).catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  const catCounts = CATEGORIES.reduce<Record<string, number>>((acc, cat) => {
    acc[cat] = allRequests.filter(r => r.category === cat).length;
    return acc;
  }, {});

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f0f5ff] dark:bg-zinc-950">
        <Loader2 className="w-6 h-6 animate-spin text-[#1e3a60]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f0f5ff] dark:bg-zinc-950 text-stone-900 dark:text-stone-100">
      <DoneeHero myRequests={myRequests} publicRequests={allRequests} />
      <HowItWorksSection />
      <CategoryStarterSection catCounts={catCounts} />
      <MyRequestsSection requests={myRequests} />
      <CommunityBoardSection requests={allRequests} />
    </div>
  );
}
