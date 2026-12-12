// Central feature flags.
//
// Monetary CAMPAIGNS and online money DONATIONS are postponed per the In-Kind
// Donation Blueprint (the MVP focuses on verified in-kind item matching).
// All campaign/donation code is kept intact behind this flag — flip `money`
// back to `true` to re-enable those features everywhere at once.
//
// `bottomBlur` is the site-wide bottom fade band (SiteBottomBlur → GradualBlur).
// Temporarily switched off; the component and GradualBlur are untouched and
// still mounted in layout.tsx, so flipping this back to `true` restores the band
// exactly as it was.
// `ngoRegistration`: NGO self-signup. Off unless NEXT_PUBLIC_NGO_ENABLED="true"
// (owner, 2026-10-10): production shows every NGO sign-up button as "Coming soon"
// and the backend refuses NGO signup (app.ngo.signup-enabled); staging turns both on.
//
// `cinematicLanding` is the scroll-driven film hidden under the home hero ("One
// small thing can become a big thing" → "It finds its person"; see
// src/sections/landing/cinematic/README.md). On scroll the hero slides off it
// and the film plays (src/components/cinematic/HeroFilm.tsx). While false, its
// code is not even downloaded — HeroFilm loads it with next/dynamic.
//
// `fundraising`: donee money-fundraiser applications (handoff screens F01–F12,
// 2026-10-16). Off unless NEXT_PUBLIC_FUNDRAISING_ENABLED="true"; the backend
// has its own switch (fundraising.enabled) and answers 404 while it is off.
// `sahas`: Sahas Charitable Trust campaigns (/sahas, 2026-11-03). Off unless
// NEXT_PUBLIC_SAHAS_ENABLED="true"; the backend has its own switch (sahas.enabled)
// and answers 404 while it is off.
export const FEATURES: {
  money: boolean;
  bottomBlur: boolean;
  ngoRegistration: boolean;
  /** Public NGO drive sections (home + live needs). On by default; NEXT_PUBLIC_NGO_DRIVES="false" hides them. Separate from NGO signup (owner, 2026-12-09). */
  ngoDrives: boolean;
  cinematicLanding: boolean;
  fundraising: boolean;
  sahas: boolean;
  /** New guest home (design: _design-drafts/home-focused). Off brings the old home back. */
  newHome: boolean;
} = {
  money: false,
  bottomBlur: false,
  ngoRegistration: process.env.NEXT_PUBLIC_NGO_ENABLED === "true",
  ngoDrives: process.env.NEXT_PUBLIC_NGO_DRIVES !== "false",
  cinematicLanding: false, // off 2026-12-12 (UI audit): 13,000px scroll, page jump when it ends
  fundraising: process.env.NEXT_PUBLIC_FUNDRAISING_ENABLED === "true",
  sahas: process.env.NEXT_PUBLIC_SAHAS_ENABLED === "true",
  newHome: process.env.NEXT_PUBLIC_NEW_HOME !== "false",
};
