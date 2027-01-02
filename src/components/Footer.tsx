"use client";

import React from "react";
import { CareNestLogo } from "@/components/Navbar";
import Link from "@/components/AppLink";
// Visitor path without the internal /en segment, so server and client agree (React #418).
import { useSitePathname as usePathname } from "@/lib/useSitePathname";
import { useAuth } from "@/hooks/useAuth";
import { FEATURES } from "@/lib/features";
import { MapPin, Phone, Mail } from "lucide-react";
import { SOCIAL_LINKS, type SocialLink } from "@/config/social";
import { CITY_PAGES } from "@/lib/cityPages";
import { initiatives } from "@/lib/initiatives";
import { LandingText } from "@/components/LandingTranslation";
import { useTranslations } from "next-intl";

/**
 * Footer Dark Theme Color Palette
 * Defined once as constants for consistency and maintainability.
 */
export const FOOTER_COLORS = {
  bg: "#120c04",
  textHeading: "#FFFFFF",
  textBody: "#D9CCBB",
  accent: "#E58A4B",
  disabled: "#8A7B6B",
  border: "rgba(255, 255, 255, 0.12)",
  separator: "rgba(255, 255, 255, 0.25)",
  socialBg: "rgba(255, 255, 255, 0.08)",
  socialHoverBg: "#B4541A",
  brandCause: "#FFFFFF",
  brandKind: "#E58A4B",
} as const;

export interface FooterProps {
  /**
   * Optional user role override ("DONOR" | "DONEE" | "NGO" etc.).
   * If omitted, reads from `useAuth().user?.role`.
   */
  role?: string | null;
}

export interface SupportLinkItem {
  href: string;
  label: string;
  disabled?: boolean;
}

export const FOOTER_LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms & Conditions" },
  { href: "/refund", label: "Refund & Cancellation Policy" },
  { href: "/razorpay", label: "Razorpay Policies" },
  { href: "/terms#payments", label: "Donation Policy" },
  { href: "/contact", label: "Contact Us" },
] as const;

/**
 * Returns the "Get Support" links based on user role.
 * - Guest (not logged in): Create an account, My dashboard (/login), Register your NGO, Help & FAQ, Read our Blog
 * - Logged-in Donor / Donee: In-kind requests (at top!), My dashboard (/dashboard), Help & FAQ, Read our Blog
 */
/** Catalogue key (footer.*) for each English link label; data above stays English for callers and tests. */
const LABEL_KEYS: Record<string, string> = {
  "In-kind requests": "inkindRequests",
  "My dashboard": "myDashboard",
  "Safety guidelines": "safety",
  "Help & FAQ": "helpFaq",
  "Read our Blog": "blog",
  "Create an account": "createAccount",
  "Register your NGO": "registerNgo",
  "Register your NGO · Coming soon": "registerNgoSoon",
  "Privacy Policy": "legal.privacy",
  "Terms & Conditions": "legal.terms",
  "Refund & Cancellation Policy": "legal.refund",
  "Razorpay Policies": "legal.razorpay",
  "Donation Policy": "legal.donation",
  "Contact Us": "legal.contactUs",
};

export function getSupportLinks(role?: string | null): SupportLinkItem[] {
  const isDonorOrDonee = role === "DONOR" || role === "DONEE" || role === "RECIPIENT";
  const isNgo = role === "NGO" || role === "NGO_PARTNER";

  if (isDonorOrDonee) {
    return [
      { href: "/requests", label: "In-kind requests" },
      { href: "/dashboard", label: "My dashboard" },
      ...(FEATURES?.sahas ? [{ href: "/sahas", label: "CauseKind Campaigns" }] : []),
      { href: "/faq", label: "Help & FAQ" },
      { href: "/blog", label: "Read our Blog" },
      { href: "/ngo", label: "For NGOs" },
    ];
  }

  if (isNgo) {
    return [
      { href: "/", label: "My dashboard" },
      ...(FEATURES?.sahas ? [{ href: "/sahas", label: "CauseKind Campaigns" }] : []),
      { href: "/faq", label: "Help & FAQ" },
      { href: "/blog", label: "Read our Blog" },
    ];
  }

  // Guest (not logged in)
  const isNgoLive = Boolean(FEATURES?.ngoRegistration);

  return [
    { href: "/register", label: "Create an account" },
    { href: "/login", label: "My dashboard" },
    {
      href: isNgoLive ? "/register?role=NGO" : "",
      label: isNgoLive ? "Register your NGO" : "Register your NGO · Coming soon",
      disabled: !isNgoLive,
    },
    ...(FEATURES?.sahas ? [{ href: "/sahas", label: "CauseKind Campaigns" }] : []),
    { href: "/faq", label: "Help & FAQ" },
    { href: "/blog", label: "Read our Blog" },
    { href: "/ngo", label: "For NGOs" },
  ];
}

/** Pixel-perfect SVG icons for the 6 official social platforms. */
function SocialIcon({ id }: { id: SocialLink["id"] }) {
  switch (id) {
    case "instagram":
      return (
        <svg className="w-4.5 h-4.5 fill-none stroke-current" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      );
    case "linkedin":
      return (
        <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      );
    case "youtube":
      return (
        <svg className="w-4.5 h-4.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case "facebook":
      return (
        <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      );
    case "x":
      return (
        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
  }
}

/**
 * Shared Site Footer for CauseKind.
 * Renders identical dark layout and bottom bar for all roles,
 * varying only the "Get Support" links based on user role.
 */
export function Footer({ role }: FooterProps) {
  const pathname = usePathname();
  const { user, isRestoring } = useAuth();
  // Catalogue keys work on every page (the landing helpers only ran on / and /ngo).
  const t = useTranslations("footer");
  const label = (english: string) => (LABEL_KEYS[english] ? t(LABEL_KEYS[english]) : english);

  // If role is explicitly provided, use it; otherwise read from auth state
  const effectiveRole = role !== undefined ? role : (isRestoring ? undefined : (user?.role ?? null));

  const isWizard =
    pathname === "/items/new" ||
    (pathname?.startsWith("/items/") && pathname?.endsWith("/edit")) ||
    (pathname?.startsWith("/requests/") && pathname?.endsWith("/offer")) ||
    pathname === "/donations/offer";

  if (
    pathname?.startsWith("/super-admin") ||
    pathname?.startsWith("/admin/dashboard") ||
    isWizard ||
    effectiveRole === "SUPER_ADMIN"
  ) {
    return null;
  }

  const supportLinks = getSupportLinks(effectiveRole);

  return (
    <footer
      className="bg-[#120c04] text-[#D9CCBB] border-t border-white/[0.12] pb-20 md:pb-0"
      id="footer"
    >
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        {/*
          Responsive layout:
          - Mobile: 2 columns grid
            1. Brand: col-span-2 (full width)
            2. Get Support: col-span-1 (left)
            3. Our Trust Promise: col-span-1 (right, side-by-side with Get Support)
            4. Contact: col-span-2 (full width below)
          - Desktop (md:): 4 columns side by side
        */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-8 lg:gap-x-10 items-start text-sm">
          {/* Column 1: Brand */}
          <div className="col-span-2 md:col-span-1 flex flex-col items-center text-center md:items-start md:text-left space-y-3.5">
            <Link href="/" className="inline-block" aria-label={t("homeAria")}>
              <div className="inline-flex items-center [&_.text-stone-900]:text-[#F7EFE4]! [&_.ck-logo-kind-shimmer]:text-[#E8894A]!">
                <CareNestLogo size="lg" seasonal={false} />
              </div>
            </Link>
            <p className="text-[#D9CCBB] text-sm leading-relaxed font-medium max-w-xs mx-auto md:mx-0 md:max-w-none">
              {t("tagline")}
            </p>

            {/* Footer Donate button removed (owner, 2026-12-08). */}

            {/* Social Icons: Single line flex on mobile (6 in a row), 3x2 grid on desktop */}
            <div
              className="flex flex-nowrap justify-center gap-2 md:grid md:grid-cols-3 md:gap-3 md:w-fit pt-1"
              role="group" aria-label={t("socialLinks")}
            >
              {SOCIAL_LINKS.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={item.ariaLabel}
                  className="w-9 h-9 md:w-10 md:h-10 rounded-full bg-white/[0.08] text-white hover:bg-[#B4541A] hover:text-white focus-visible:bg-[#B4541A] focus-visible:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E58A4B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#120c04] transition-all duration-200 inline-flex items-center justify-center shrink-0"
                >
                  <SocialIcon id={item.id} />
                </a>
              ))}
            </div>
          </div>

          {/* Column 2: Get Support */}
          <div className="col-span-1 md:col-span-1 space-y-3">
            <p className="font-bold text-white tracking-wider uppercase text-xs">
              {t("getSupport")}
            </p>
            <ul className="md:space-y-2 text-[#D9CCBB] text-sm font-medium">
              {supportLinks.map((link) => (
                <li key={link.label}>
                  {link.href && !link.disabled ? (
                    <Link
                      href={link.href}
                      className="flex min-h-10 items-center md:inline-block md:min-h-0 md:py-1 md:-my-1 hover:text-[#E58A4B] hover:underline underline-offset-4 transition-colors duration-200"
                    >
                      {label(link.label)}
                    </Link>
                  ) : (
                    <span
                      className="text-[#8A7B6B] cursor-not-allowed select-none inline-block"
                      aria-disabled="true"
                      tabIndex={-1}
                    >
                      {label(link.label)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Our Trust Promise */}
          <div className="col-span-1 md:col-span-1 space-y-3">
            <p className="font-bold text-white tracking-wider uppercase text-xs">
              {t("trust")}
            </p>
            <ul className="md:space-y-2.5 text-[#D9CCBB] text-sm font-medium">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#B4541A]" aria-hidden="true" />
                <span>{t("adminVerifiedFull")}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#B4541A]" aria-hidden="true" />
                <span>{t("otpHandovers")}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#B4541A]" aria-hidden="true" />
                <span>{t("certificates")}</span>
              </li>
            </ul>
          </div>

          {/* Column 4: Contact */}
          <div className="col-span-2 md:col-span-1 space-y-3">
            <p className="font-bold text-white tracking-wider uppercase text-xs">
              {t("contactHeading")}
            </p>
            <div className="space-y-2 md:space-y-3 text-sm text-[#D9CCBB]">
              {/* Item 1: Address */}
              <div className="flex flex-row items-start text-left gap-3 md:gap-2.5">
                <div
                  className="w-8 h-8 rounded-full bg-white/[0.08] text-white flex items-center justify-center shrink-0 md:w-auto md:h-auto md:rounded-none md:bg-transparent md:border-0 md:mt-0.5"
                  aria-hidden="true"
                >
                  <MapPin className="w-4 h-4 md:w-4 md:h-4 text-white md:text-[#E58A4B] shrink-0" aria-hidden="true" />
                </div>
                <span className="leading-relaxed pt-1 md:pt-0">
                  {/* A postal address: shown as written, never translated. */}
                  3rd Floor, Apoorva CHS, 19, Vartak School Road, Veer Savarkar Nagar, Anand Nagar, Vasai West, Vasai-Virar, Maharashtra 401202
                </span>
              </div>

              {/* Item 2: WhatsApp (this number takes chats, not calls) */}
              <div className="flex flex-row items-center text-left gap-3 md:gap-2.5">
                <div
                  className="w-8 h-8 rounded-full bg-white/[0.08] text-white flex items-center justify-center shrink-0 md:w-auto md:h-auto md:rounded-none md:bg-transparent md:border-0"
                  aria-hidden="true"
                >
                  <Phone className="w-4 h-4 md:w-4 md:h-4 text-white md:text-[#E58A4B] shrink-0" aria-hidden="true" />
                </div>
                <a
                  href="https://wa.me/917887890208"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] md:min-h-0 inline-flex items-center hover:text-[#E58A4B] transition-colors"
                >
                  WhatsApp: +91 7887890208
                </a>
              </div>

              {/* Item 3: Email */}
              <div className="flex flex-row items-center text-left gap-3 md:gap-2.5">
                <div
                  className="w-8 h-8 rounded-full bg-white/[0.08] text-white flex items-center justify-center shrink-0 md:w-auto md:h-auto md:rounded-none md:bg-transparent md:border-0"
                  aria-hidden="true"
                >
                  <Mail className="w-4 h-4 md:w-4 md:h-4 text-white md:text-[#E58A4B] shrink-0" aria-hidden="true" />
                </div>
                <a
                  href="mailto:support@causekind.com"
                  className="min-h-[44px] md:min-h-0 inline-flex items-center hover:text-[#E58A4B] transition-colors"
                >
                  support@causekind.com
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* City guide pages (UI audit: only category pages linked them). City names are proper nouns: not translated. */}
        <nav aria-label={t("cities")} className="mt-8 text-sm">
          <p className="font-bold text-white tracking-wider uppercase text-xs mb-2">{t("cities")}</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[#D9CCBB] font-medium">
            {CITY_PAGES.map((city) => (
              <li key={city.slug}>
                <Link
                  href={`/requests/city/${city.slug}`}
                  className="inline-flex min-h-11 md:min-h-0 items-center py-1 hover:text-[#E58A4B] hover:underline underline-offset-4 transition-colors duration-200"
                >
                  {city.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Cause pages (UI audit: not linked from the header, footer or home page). */}
        <div className="mt-6 text-sm">
          <p className="font-bold text-white tracking-wider uppercase text-xs mb-2"><LandingText>Causes we support</LandingText></p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[#D9CCBB] font-medium">
            {initiatives.map((item) => (
              <li key={item.slug}>
                <Link
                  href={`/initiatives/${item.slug}`}
                  className="inline-flex min-h-11 md:min-h-0 items-center py-1 hover:text-[#E58A4B] hover:underline underline-offset-4 transition-colors duration-200"
                >
                  <LandingText>{item.shortTitle}</LandingText>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Divider above bottom bar */}
      <div className="border-t border-white/[0.12] py-4 px-4 sm:px-6">
        <div className="mx-auto max-w-7xl flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-[#D9CCBB] font-medium">
          {/* Left: Copyright */}
          <div className="text-center md:text-left xl:shrink-0 xl:whitespace-nowrap">
            © 2027 <span className="font-bold text-white">Cause</span><span className="font-bold text-[#E58A4B]">Kind</span>. {t("rights")}
          </div>

          {/* Right: Legal Links. One line from xl (1280px) up (owner, 26 Nov 2026);
              narrower screens still wrap, as before. */}
          <div className="flex flex-wrap xl:flex-nowrap items-center justify-center md:justify-end gap-x-2.5 sm:gap-x-3 gap-y-1 sm:gap-y-1.5 text-center xl:whitespace-nowrap">
            {FOOTER_LEGAL_LINKS.map((item, idx) => (
              <React.Fragment key={item.href}>
                {idx > 0 && (
                  <span className="hidden sm:inline-block h-3 w-px bg-white/25" aria-hidden="true" />
                )}
                <Link
                  href={item.href}
                  className="inline-flex min-h-11 items-center px-1 py-2.5 font-medium text-[#D9CCBB] hover:text-[#E58A4B] hover:underline underline-offset-4 transition-colors"
                >
                  {label(item.label)}
                </Link>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}

/**
 * Backwards-compatible export mapping to Footer.
 */
export const SiteFooter = Footer;
export default Footer;
