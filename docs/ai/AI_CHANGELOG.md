# AI CHANGELOG

## Current State

Documentation/audit phase completed (2026-09-26).

Application code has NOT been modified during this audit. The only files added
are the documentation files in `docs/ai/`.

Pre-existing state recorded by the audit (uncommitted on branch
`landingpageredesignvarun`, on top of commit `cf02eb3`):
- Mobile (<768) landing redesign, cinematic film under the hero, font/nav/perf
  work, and the new "Where does my support go?" photo table.
- "What is CauseKind?" is incomplete: `HomeClient.tsx` imports
  `src/components/home/whatIsCauseKind/WhatIsCauseKind.tsx`, which does not
  exist → the app does not compile.

---

## Entry format (append newest at the bottom)

## YYYY-MM-DD — SECTION NAME

### Files Changed
-

### New Dependencies
-

### Animation Changes
-

### Responsive Changes
-

### Important Decisions
-

### Known Issues
-

### Status
-

## 2026-09-26 — Landing page build error (What is CauseKind? slot)

### Files Changed
- `src/app/HomeClient.tsx` — replaced the import/render of the missing `whatIsCauseKind/WhatIsCauseKind` with `WhoAreWeSection`.

### New Dependencies
- None

### Animation Changes
- None (WhoAreWeSection renders with its existing animations).

### Responsive Changes
- None

### Important Decisions
- Minimal fix: restore the existing About section instead of writing the unbuilt typographic section. `components/home/whatIsCauseKind/` (CSS + fonts) is kept for when that section is built.

### Known Issues
- "What is CauseKind?" typographic installation still not implemented.

### Status
- Dev server renders `/` and `/about` (HTTP 200); type-check clean.

## 2026-09-26 — Cinematic film: map framing, thought cloud, phone framing, nav

### Files Changed
- `src/sections/landing/Chapter2TheEcosystem.tsx` — map camera: new whole-ring key (ring + "10 KM" label fit above the captions on phones / right of them on desktop), new route push-in key (cam 3 at t=46.5), close-up moved to cam 4.
- `src/sections/landing/Chapter1TheUnusedThing.tsx` — thought cloud is one scalloped path (`cloudPath`, arc-length-spaced bumps) with two-line text in Fraunces; separate landscape/portrait clouds (`CLOUD_L`, `CLOUD_P`, visibility set in `measure()`); portrait camera keys re-centred on the girl; portrait establishing shot tighter; "You don't need it / But someone might" sized and tracked to fit phones.
- `src/components/cinematic/CinematicOrchestrator.tsx` — nav-hide trigger `refreshPriority: -1` (it was measured before Chapter 2's pin after `ScrollTrigger.sort()`, so the header/dock returned mid-film).

### New Dependencies
- None

### Animation Changes
- Cloud: single DrawSVG stroke instead of 12 circle strokes; cloud scale uses `transformOrigin: 50% 50%`.
- Map: ring first, then zoom along the route, then the portal close-up (both breakpoints).

### Responsive Changes
- Portrait-only camera, cloud position and headline sizing (`max-md:` classes).

### Important Decisions
- Two cloud variants instead of re-computing one path at runtime, so DrawSVG lengths stay fixed.

### Known Issues
- Not re-profiled for frame time after these changes.

### Status
- Verified by headless screenshots at 390×844 and 1878×854; header/dock hidden through both chapters; type-check clean.

## 2026-09-26 — How it works (phone): scroll stack + card typography

### Files Changed
- `src/components/home/HowItWorksSection.tsx` — phone view: `SnapCarousel` replaced by a sticky scroll stack (`<ol>` of cards keyed by tab); new `MobileStepCard` (mono "STEP 01 / 04" folio, 1.45rem 800-weight title, 0.95rem description, large faint italic serif numeral, role colour via `--role`/`--soft`); section `max-md:[overflow:clip_visible]`.
- `src/components/home/HowItWorksStack.module.css` — new.
- `src/styles.css` — removed the now-unused `.ck-hiw-m*` carousel rules and `ck-m-rise` keyframes.

### New Dependencies
- None

### Animation Changes
- Sticky stacking (no JS). Depth via `animation-timeline` on the next card's `view-timeline` (scale 0.94 + shade layer; card stays opaque). Reduced motion: no animations.

### Responsive Changes
- < 768 only. Desktop/tablet grid unchanged.

### Important Decisions
- Global fonts only (Roboto Mono, Source Serif 4) so the section needs no `next/font` import (keeps Vitest imports working).

### Known Issues
- Browsers without scroll-driven animations get the stack without the sink/shade.

### Status
- Verified with headless screenshots at 390×844; no horizontal overflow; type-check clean.

## 2026-09-26 — The problem we solve: removed

### Files Changed
- `src/app/HomeClient.tsx` — removed `ProblemSolutionSection` import and render (all breakpoints).
- `src/components/home/DashedJourneyRoad.tsx` — removed its `problem-solution-section` stop.

### New Dependencies
- None

### Animation Changes
- Section's GSAP timeline no longer runs.

### Responsive Changes
- None beyond the removal.

### Important Decisions
- Component file `ProblemSolutionSection.tsx` kept (not rendered), consistent with other retired sections.

### Known Issues
- None

### Status
- Home page renders (HTTP 200) without the section; type-check clean.

## 2026-09-26 — Film: sticky tracks, title hold, phone line placement

### Files Changed
- `src/components/cinematic/CinematicOrchestrator.tsx` — server-rendered now (HeroFilm imports it statically); each chapter sits in a CSS-height track (`.track1` / `.track2`); chapters load via `next/dynamic` (`ssr:false`) with server-rendered stand-ins (`Chapter1Poster` = the title card, `Chapter2Poster` = night stage); `<noscript>` collapses the tracks; the `ScrollTrigger.sort()/refresh()` effect is gone.
- `src/components/cinematic/HeroFilm.tsx` — static import of the orchestrator.
- `src/sections/landing/Chapter1TheUnusedThing.tsx` — GSAP pin removed; triggers measure the track (`root.parentElement`); film starts after the hero lead-in **plus a title hold** (0.6 x stage height) so the title card is always read; portrait-only: "YOU DON'T NEED IT." sits below the bag (`--c1-line-y: 63%`, bag eases up/shrinks at 48.4). Desktop layout unchanged.
- `src/sections/landing/Chapter2TheEcosystem.tsx` — pin removed; entry scrub and main timeline measured on the track.
- `src/sections/landing/cinematic/cinematic.module.css` — `.track`, `.track > .stage { position: sticky; top: 0 }`, `.track1` / `.track2` heights (portrait shorter); reduced motion: tracks auto height, stage static.
- `src/sections/landing/cinematic/rig.ts` — `warmTimeline` warms each step forward-and-back inside one task (never leaves the timeline mid-film).
- `src/sections/landing/cinematic/fonts.ts` — `preload: false`.

### New Dependencies
- None

### Animation Changes
- Same timelines; they now scrub over sticky stages instead of GSAP pins.

### Responsive Changes
- Portrait: line placement under the bag. Landscape/desktop untouched.

### Important Decisions
- The film's scroll length must exist in the server HTML. Late-mounted pins grew the page from ~7k to ~18k px after load, so a quick early scroll went straight past the film and a refresh restored into the film instead of the section the reader was on.
- Triggers must measure the track, never the sticky stage.

### Known Issues
- None known.

### Status
- Verified in headless Chrome (390x844 at 4x CPU slowdown, and 1440x900): title card present on a fast early flick; "YOU DON'T NEED IT." below the bag on phone; a refresh at Trust stays at Trust (phone and desktop).

## 2026-09-26 — How it works (phone): horizontal auto-advancing carousel

### Files Changed
- `src/components/home/HowItWorksSection.tsx` — phone scroll stack removed. The three role panels share one grid cell; the active panel is centred, the next waits off to the right and the previous off to the left, so a switch slides the steps horizontally, card by card. Roles auto-advance every `AUTO_ADVANCE_MS` (2000 ms) on phones (`max-width: 767.98px`) while the section is at least 35% on screen; tapping a tab, arrow keys or a horizontal swipe hands control to the reader (auto-advance stops). New compact `MobileStepCard` row (italic serif numeral, title, description, role icon). Progress segments under the tabs. Section back to `overflow-hidden`.
- `src/components/home/HowItWorksMobile.module.css` — new.
- `src/components/home/HowItWorksStack.module.css` — deleted.

### New Dependencies
- None

### Animation Changes
- CSS transitions only (transform/opacity); segment fill is a CSS keyframe keyed per role. Reduced motion: no auto-advance, no transitions.

### Responsive Changes
- < 768 only. Desktop/tablet grid unchanged.

### Important Decisions
- All panels are always mounted in one grid cell so the block keeps the tallest role's height and the CTA never jumps on a switch.

### Known Issues
- 2 s per role is shorter than it takes to read four steps; it is the requested timing (change `AUTO_ADVANCE_MS`).

### Status
- Verified at 390x844: donor -> donee -> NGO -> donor every ~2 s, block height constant (365 px), a tab tap stops auto-advance; type-check clean.

## 2026-09-26 — Trust & safety / Founder's note: removals

### Files Changed
- `src/components/home/TrustSafetySection.tsx` — removed the shield graphic (phone SVG; desktop/tablet assembled shield and its GSAP steps), the `ShieldCheck` icon in the "TRUST & SAFETY" pill, and the one-time-code / public-place note (both views). Unused `ShieldCheck`/`KeyRound` imports and refs removed.
- `src/components/home/FoundersNoteSection.tsx` — removed the dev-only "PLACEHOLDER (Hidden in Production)" badge (both views). The section still renders `null` in production while `FOUNDER.isPlaceholder` is true.

### New Dependencies
- None

### Animation Changes
- Desktop Trust timeline now starts with the card deal.

### Responsive Changes
- None

### Important Decisions
- The one-time-code wording in the FAQ, HandoverJourney and InKindProof is untouched (only the Trust banner was asked for).

### Known Issues
- None

### Status
- Type-check clean; text and shield absent in the rendered page.

## 2026-09-26 — Film title card: never hidden

### Files Changed
- `src/sections/landing/Chapter1TheUnusedThing.tsx` — removed the scroll-scrubbed word reveal and the title/eyebrow exit tweens from the film timeline. New `syncTitle`: on every scroll (rAF-throttled), resize and ScrollTrigger refresh it measures the page live and sets `data-state` on `.c1-title`: `before` (hero bottom below 92% of the viewport, so the hero still covers the stage), `in`, or `after` (past the film start = lead + hold + 2vh). Coming back from `after` snaps the film's scrub tween (`getTween().progress(1)`) so the film is on its first frame behind the returning title. Words carry `--i` for stagger.
- `src/sections/landing/cinematic/cinematic.module.css` — `.titleCard` / `.titleEyebrow` state rules: `before` = words below their masks (no transition), `in` = words rise (0.75s, 55ms stagger), `after` = masks lift and fade (0.55s); back to `in` from `after` in about 0.3s. No state = visible.

### New Dependencies
- None

### Animation Changes
- Title rise/exit are CSS transitions (compositor) keyed off scroll position instead of scrubbed GSAP tweens.

### Responsive Changes
- None (same on all widths).

### Important Decisions
- Root cause: the reveal was scrubbed (`scrub: 0.6`). On phones GSAP lag smoothing is on (SmoothScroll turns it off only for fine pointers), so during a busy load the scrub advanced ~33ms per long frame and the words sat half-risen inside their masks. Title visibility must never depend on the GSAP clock or cached trigger positions.

### Known Issues
- In the dev build, a refresh far down the page can take several seconds (15s at 4x CPU) to hydrate before the real chapter mounts; the server-rendered title stand-in is shown (fully visible) meanwhile.

### Status
- Stress-tested at 4x CPU on 390x844 and 1440x900 (fast flick after refresh, refresh on the title, fast scroll up from inside the film, refresh at Trust then scroll up, top-and-back replay, 40px slow pass both ways): the title is fully visible in every settled sample; the only non-visible samples are the first frames of the intended rise/return transitions.

## 2026-09-26 — About CauseKind (phone): "Good things shouldn't sit unused" journey

### Files Changed
- `src/components/home/AboutJourneyMobile.tsx` — new. SVG illustration (viewBox 360x440): a shelf "At home · unused" with a book, school bag, shirt and laptop (dimmed, dust drifting); one at a time each lifts off (dashed outline marks the freed space), travels into the CauseKind heart ("Matched" + pulse), then on to a verified person or an NGO on a "Nearby · within 10 km" map; each destination has a NEEDS bubble showing the item it needs, which turns into GOT IT + tick on arrival. Caption under it names the item and where it went. Loops (~19 s).
- `src/components/home/WhoAreWeSection.tsx` — the broken `MobileEcosystem` (characters and hub inside zero-size absolute wrappers, so they piled into the top-left corner and left the space empty) replaced by `<AboutJourneyMobile items={JOURNEY_ITEMS} Person={DoneeSvg} Ngo={NgoSvg} />`; `useRevealOnce`/`stagger` import removed.
- `src/components/home/WhoAreWeSection.module.css` — `.journey` / `.j*` styles (light + dark).

### New Dependencies
- None

### Animation Changes
- One rAF loop, only while >= 30% on screen and the tab is visible, writing one transform per frame (the travelling item); phase changes (5 per item) are data attributes animated with CSS transitions/keyframes. Reduced motion: a still frame (bag matched in CauseKind), no loop.

### Responsive Changes
- < 768 only (`md:hidden`). Desktop/tablet ecosystem unchanged.

### Important Decisions
- Captions state only what the product does (from a shelf at home to a verified person / an NGO nearby); no invented people, distances or counts beyond the existing "within 10 km" fact.

### Known Issues
- None

### Status
- Verified at 390x844 (light + dark): frames for wake, travel, match, delivery and all-delivered; no horizontal overflow; type-check clean.

## 2026-09-26 — Chapter 2: captions never stuck; radar sweeps from the centre; How it works phone carousel hidden on PC

### Files Changed
- `src/sections/landing/Chapter2TheEcosystem.tsx` — caption word rises/fades (cap 1–3, final line) removed from the scrubbed timeline; `syncCaps` sets `data-on` from the live trigger position (windows in timeline units: 8–21.8, 30–54, 63–81, 89.5+). Radar: user-space radial gradient centred on the hub + bright leading edge + three-step trail (`SWEEP_TRAIL`); rotated with SVG `rotate(a HUB.x HUB.y)` (GSAP `svgOrigin` is root-SVG coordinates and, inside the moving camera, put the pivot on the ring).
- `src/sections/landing/cinematic/cinematic.module.css` — `.cap` states.
- `src/components/home/HowItWorksMobile.module.css` — `.viewport` / `.segs` display only below 768px (their `display` overrode Tailwind `md:hidden`, so the phone step list showed on PC).

### Status
- 4x CPU, 1440x900 and 390x844: parked 0.6 units into each caption window → words fully visible; outside a window → hidden. Radar screenshots show the beam from the hub. How it works: 1440/1024/800 show only the desktop grid, 390 only the carousel. Type-check clean.

## 2026-09-28 — Trust & safety and Founder's note: new phone designs (< 768 only)

### Files Changed
- `src/components/home/TrustSafetySection.tsx` — `TrustSafetyMobile` rewritten: the `SnapCarousel` swipe row is replaced by a scroll-stacking deck (each role card CSS-sticky one 3rem tab row lower than the last, so the cards pile into a coloured donor/donee/NGO index and leave together); the 4-up stat strip becomes a 2×2 "ticket" with a dashed tear line and notches. Left-aligned editorial header ("for everyone." in Fraunces italic). `SnapCarousel` import dropped; `BadgeCheck` and `galleryFonts` added.
- `src/components/home/TrustSafetyMobile.module.css` — new, phone styles for the above.
- `src/components/home/FoundersNoteSection.tsx` — `FoundersNoteMobile` rewritten as a letter: founder photo (or the placeholder avatar) as a taped print beside the heading, hanging over the corner of a folded sheet on an envelope; "Dear neighbour,", the unchanged two paragraphs in Fraunces, a two-homes route doodle ("just a few streets away"), "With warmth," + handwritten name (or `FOUNDER.signature`), a CauseKind ₹0 stamp with a "within 10 km" postmark, typed name + title.
- `src/components/home/FoundersNoteMobile.module.css` — new, phone styles for the above.

### Animation Changes
- Trust: CSS `position: sticky` only (no JS, no scroll listener); one `useRevealOnce` reveal.
- Founder: section reveal (print scale-in, sheet rise); the doodle and the sign-off have their own `useRevealOnce`, so the route "draws" (a paper-coloured cover slides off on scaleX), the heart pops and the postmark stamps on (scale + opacity) when each reaches the screen. Transform/opacity only; reduced motion = final state.

### Responsive Changes
- Phone components only (`md:hidden` branch). Desktop (`TrustSafetyFull`/`FoundersNoteFull` desktop) and tablet (768–1023) untouched. Heading and print scale with `clamp()` so 360px phones keep "Neighbours" clear of the photo.

### Important Decisions
- Trust copy and stats unchanged. Founder copy unchanged apart from letter conventions ("Dear neighbour,", "With warmth,", "just a few streets away").
- The photo is sized for a real portrait (≈140px wide print, `object-top`); set `FOUNDER.photo` to show it. The section still renders `null` in production while `FOUNDER.isPlaceholder` is true.
- Trust on phones is now longer than the old swipe row (the three cards are read in turn instead of swiped): ≈1,370px at 390px wide, about 1.6 screens.

### Known Issues
- None

### Status
- Headless Edge at 390x844 and 360x844 (light + dark) and 1440x900: deck stacks and releases, ticket and letter render, no horizontal overflow; desktop Trust unchanged. Type-check clean.

## 2026-09-28 — Merge feature/landing-page-redesign (PC sections only) + phone About crash fix

### Files Changed
- Merge commit `5b376b4` (`-s ours` base: this branch's tree). PC view (>= 1024px) of four sections comes from `feature/landing-page-redesign`, copied to `src/components/home/desktop/`: `WhoAreWeDesktop`, `HowItWorksDesktop` (layoutId `activeTabPillDesktop`, tab ids `tab-d-*`/`tabpanel-d-*`), `FoundersNoteDesktop`, `FinalCtaDesktop`. `HomeClient.tsx` renders them in `hidden lg:block` (PC first, so DashedJourneyRoad's id lookups hit the visible copy) and this branch's components in `lg:hidden`.
- From the redesign as dependencies/data: `src/components/FlipCard.tsx`, `src/lib/landingConstants.ts` (HOME_ROLE_COLORS, HOW_IT_WORKS_AUTOPLAY_MS, founder Ramzan Hasnani + `/images/ramzan-hasnani.webp`, real Instagram/LinkedIn), `public/images/ramzan-hasnani.webp`.
- Not taken (per the merge rules): RoleHome/logged-in desktop home, their mobile views, Google reviews, Navbar/MobileUI/Hero/film changes, causekind-way pages, package.json (matter-js, playwright), loose .py/prompt files.
- `src/components/home/AboutJourneyMobile.tsx` — clamp the frame delta at 0: rAF's timestamp can precede the `performance.now()` taken in `start()`, making time negative → item index -1 → TypeError that took down the rest of the phone page.

### Status
- Verified hydrated (use http://localhost:3000 — Next 16 dev blocks 127.0.0.1, so pages load un-hydrated there) at 1440x900 and 390x844: PC shows the redesign's About / How it works / Founder / Final CTA; phone shows this branch's; Google reviews on both; no page errors. Type-check clean.

## 2026-10-31 — Diwali on phones: hero, fundraisers after it, arch frames between sections (< 768 only)

### Files Changed
- `src/components/home/diwaliMobile.css` (new) — all phone styling, below 768px and scoped to the home page.
- `src/components/home/DiwaliMobileLayer.tsx` (new) — hero lights, lanterns, sparks; `DiwaliSeam` (wave, three diyas, mahal dome) between sections.
- `src/components/home/DiwaliCampaigns.tsx` (new) — live fundraisers from `fundraisers.live()`, with an empty state; never fetched on wider screens.
- `src/app/HomeClient.tsx` — mounts the above. `public/images/diwali/*` — SVG assets.

### Important Decisions
- Order on phones: hero, fundraisers, film. The fundraisers sit in HeroFilm's `hero` slot so they leave with the hero as the film's lead-in; film code unchanged. `.track1` gains 100svh in portrait to give back the scroll.
- `diwaliassets/` is untracked and unused by the page now; illustrations cut from it were removed at the user's request.

### Known Issues
- The fundraising backend returns 404 locally, so real cards were not seen; layout was tested with a browser-only stub. Live cards also need `NEXT_PUBLIC_FUNDRAISING_ENABLED` for their links to work.

## 2026-10-31 — Diwali on phones: lighter, varied section joins

- Fundraisers moved to a light butter ground with plain rounded cards. Dark maroon ground and the repeated dome/three-diya seam removed.
- `DiwaliSeam` now takes a `kind`: `line`, `edge`, `diya`, `arch-bulbs`, `arch-step`, `arch-swell`. Each arch is used once; Reviews to Credits has no separator.
- `diwaliassets/` now holds three WhatsApp reference images; the earlier sheets are gone from that folder.

## 2026-10-31 — Diwali on phones: more lanterns and diyas

- Round paper lanterns (`lantern-round.svg`) hang from selected seams and the fundraisers; `DiwaliSeam` gains `lanterns` and `diyas`. Three-lamp clusters added after About and before the Founder note, five above the footer.

## 2026-10-31 — Fundraisers on phones: arrows

- `DiwaliCampaigns` gains previous/next arrows over the swipe row. On the last card, or when only one fundraiser is live, next links to `/fundraisers`.

## 2026-10-31 — Fundraisers on phones: pager

- Overlay arrows replaced by the Live needs pager (outlined arrows and dots below the row). Next no longer links away; "See all fundraisers" stays as the route to the full list.

## 2026-10-31 — Diwali on desktop (>= 1024, guest home)

- `src/components/home/diwaliDesktop.css` (new) carries the phone design to wide screens: night hero with the rangoli in a gold ring, lights and lanterns, butter fundraisers beside a left heading and pager, cream and butter grounds, wide arches (`public/images/diwali/wide-*`), crimson final CTA, night footer.
- `HomeClient.tsx` adds seams to the desktop tree. Order is now hero, fundraisers, film on desktop too; `.track1` gains 80svh in landscape.
- `diwaliMobile.css`: seam, lamp and fundraiser basics now also apply from 1024px, same rules in the same order. Tablets and signed-in donor and donee desktop homes unchanged.

## 2026-10-31 — Diwali on desktop: light hero and asset-sheet lanterns

- Hero ground light on desktop (night stays in dark mode). `--dw-hero*` tokens in `diwaliDesktop.css`.
- Five lanterns cut from `diwaliassets/66fa2c8b-...png` to `public/images/diwali/lantern-{kandil,brass,brass2,hex,oval}.webp`; used on desktop only. `DiwaliSeam` gains `webLanterns` and `art`. Phones keep `lantern-round.svg`.

## 2026-10-31 — Diwali on desktop: corrections

- Hero back to the night ground. `DashedJourneyRoad` no longer rendered on the page (file kept): its marker showed through the seams.
- Lanterns off Where does my support go, How it works, Reviews and Credits. Footer diyas replaced by lotuses (`lotus-pink.webp`, `lotus-gold.webp`, cut from the asset sheet).
- How it works and Trust use maroon on every tab on desktop. Sign up and footer Donate are soft gold; Log in is a maroon outline. Line seams use height, not margin.

## 2026-10-31 — Diwali when signed in

- Desktop: `RoleHome` had no `--dw-*` tokens, so the hero's text and buttons were invisible. `.ck-dw-web` now scopes the desktop theme on guest, donor and donee homes; `RoleHome` has seams and, for donors, the fundraisers. The donee home takes the festival palette on desktop.
- Phone and desktop: `DiwaliCampaigns` renders nothing for a donee. Phone: hero lantern moves clear of the header bell when signed in.

## 2026-10-31 — Diwali on phones: asset-sheet lanterns and lotus footer

- Phones use the desktop lanterns and lotuses, in the same sections as desktop: off How it works, added at the Founder's note. `lantern.svg` and `lantern-round.svg` removed.

## 2026-10-31 — Fundraisers: gliding row

- `DiwaliCampaigns`: when the cards do not all fit, the row loops continuously by scrolling itself, pausing on hover, focus and touch, and after an arrow press. A second run of cards is `aria-hidden` and out of the tab order. Fits on screen, a single card, or reduced motion: no motion. The API returns every live fundraiser; staging had one on this date.

## 2026-10-31 — Fundraiser cards: constant shape

- Photo fills a fixed frame whatever its size; chip, title and organiser keep fixed rows, Donate sits at the foot.

## 2026-12-12 — New home: "Open needs" in-kind board

- `src/components/home/give/HomeNeeds.tsx` (new, + `HomeNeeds.test.tsx`): the public in-kind requests in the give/* look. Chip, heading and "See all needs" ring link; category tabs with a sliding pill (only categories that have needs, only from 4 needs up); cards with the category paper-cut illustration (`/images/categories/<slug>-v3.webp`, or the request photo when there is one), Urgent and category chips, "N needed", "Waiting N days", and "Give this" (offer form for donors, log in first for guests). The whole card opens `/requests/{id}`.
- Layout by count: 5 = bento (newest need tall on the left; order is newest first), 4 = one row (two below 1200px), 3 = one row, 2 = two wide cards, 1 = one card; phones (<640) swipe one row. Footer band: "List an item" and "See N more needs" / "Browse all needs".
- Styles appended to `give.module.css` (block "6. Open needs"). Mounted in `HomeClient.tsx` after `HomeWhatWeDo`, not for donees. Renders nothing while the board is empty.
- Hover pass (same day): each card is "picked up" with a mouse. It tilts toward the pointer on a spring and rises; the illustration drifts the other way inside a bleeding frame (`.needPic`); glare and a role-colour spotlight follow the pointer (CSS vars `--mx`/`--my` from motion values, no re-renders); the orange thread draws round the edge (`.needThread`, Framer `pathLength`, also the keyboard focus cue); "Give this" is magnetic with a sliding arrow; the other cards dim (`.needGrid:has(> .needOn)`). Cards are dealt in with a slight turn. Touch never sets the hover state; reduced motion gets the still card.
- Descriptions removed (same day): no hover note, no description on the large card.

## 2026-12-12 — Fix: page jumped while scrolling

- `LoadWhenNear` mounts `next/dynamic` sections mid-scroll; they suspend while their code downloads, and with no Suspense boundary React fell back to `app/[locale]/loading.tsx`, hiding the whole home page (height ~12,000px → ~1,350px). The browser clamped the scroll and the visitor was thrown elsewhere on the page. `LoadWhenNear` now wraps its children in `<Suspense>` with a placeholder of the same `minHeight`; the phone tail in `HomeClient.tsx` (`mobileTailReady`) gets its own `<Suspense fallback={null}>` for the same reason.
- Scrolling row (same day): more than 4 needs become one sideways row (up to 12; 4 per view on wide screens, 3, 2, then 84% on phones) with snap scrolling, prev/next arrows that disable at the ends, and a progress bar. The bento/large card is gone; up to 4 keep the grid. "See N more needs" counts past 12.

## 2026-12-12 — New home hero on phones (< 768px)

- `GuestHomeHero.module.css` gains a phone-only block at the end (desktop and tablet untouched). Headline four lines instead of six (orange half at 0.6em as a second voice); full-width Donate with "See how it works" centred under it; the hands cut-out shown whole on a full-bleed stage, turned 48° so the arms reach in from both screen edges over a centred circle, with a soft entrance (none with reduced motion); "Small Help Big Change" and the top-givers pill placed on the picture (same grid area) instead of an empty band behind the dock; the three ways to give as full-width rows with a square thumbnail.

## 2026-12-12 — "See how it works" (PhoneAnimationSection) responsive pass

- Phones (< 768): the step list is replaced by one card under the phone (group, "N / 6", icon, title, description) with six progress segments that fill in time with the phone's timeline (motion value from the GSAP onUpdate, no re-renders) and prev/next buttons; tapping a segment jumps there. Phone zoom 0.7.
- Tablets (768–1023): the desktop two-column layout (steps left, phone right) from `md` instead of `lg`; phone zoom ~44% of the width.
- 1024–1279: text column 460px, gap 64px, phone capped at 34% of the width, so the floating hearts no longer clip at the right edge. 1280+ unchanged.
- Phones, second pass (same day): the phone and its caption now sit side by side (phone left, cropped to its body via negative margins so it lines up with the page edge; caption right: group, N/6, icon, title, description), with the six step bars and prev/next in one row under both. Floating objects are off below 768px (they would cover the caption). Phone zoom 0.46–0.6 from the width. Section ~520px tall on a 390px phone (was ~900).

## 2026-12-12 — "What we do" on tablets and phones

- `give.module.css` block "1b": tablets (640–899) show the three cards in one row, sized down, footer words on their own line; phones (< 640) get one swipe row (84% cards, snap, peek of the next, thin progress bar from `useScroll` on the row in `HomeWhatWeDo.tsx`), icon beside the title, footer words on their own line. Card reveal uses `amount: "some"` so a peeking card shows. Section ~600px on a phone (was ~1,450). Desktop (≥ 900) unchanged.
- Phones, second pass (same day): the swipe row is replaced by a fanned card deck (`Deck` / `DeckCard` in `HomeWhatWeDo.tsx`). Flick the top card left or right (90px or 500px/s), or use the arrows: it flies off and tucks in at the back; the card under it lifts as you drag; the top card tilts with the finger; a one-time nudge on first view hints at swiping. Dots show the front card; a drag never follows the link. Reduced motion: plain swaps. Hover tint is off inside the deck (sticky :hover on touch). Grid and deck are both in the HTML; CSS shows the deck below 640px.
- Phones: the section header is compact and left-aligned at the deck width ("What we do" and a small "Learn more" on one line, the two-sentence heading under them at ~1.4–1.8rem). CSS scoped to `.what .head` below 640px; the shared SectionHead is unchanged elsewhere.

## 2026-12-12 — Open needs on phones: needs tickets

- Below 640px `HomeNeeds` shows the needs as paper tickets (`NeedTickets` / `Ticket`, give.module.css block "6b"): illustration thumbnail, category (+ Urgent), title, place and who it is for, waiting days; a tear-off stub behind a dashed perforation with two punched notches (CSS mask; shadow on the wrapper) holds the quantity and Give (offer form for donors, log in first for guests). Up to 5 tickets, then a dashed ghost ticket "See N more needs" / "See all needs". Tickets are dealt in from alternating sides with a slight turn; pressing Give tilts the stub. The card grid / row and arrows are hidden on phones; the header is compact (chip and "See all needs" on one line, smaller heading); the footer band is one line with a round "List an item" button. Category tabs still filter. Tablets and desktop unchanged.
- Phones, second pass (same day): the small ticket list is replaced by a 3D coverflow of big tickets (fixed height: one ticket, whatever the count; up to 12, then "See all N needs"). Centre ticket: large illustration with category/Urgent, title, place and who for, waiting days, tear-off stub (dashed perforation, side notches) with quantity and Give. Side tickets are turned (rotateY), smaller and dimmed. Swipe follows the finger on one motion value and snaps to the nearest; tapping a side ticket brings it forward; arrows and an "N / M" counter. Links and images are not natively draggable inside the flow (that cancelled the swipe). Reduced motion: instant moves. (A sticky "scroll stack" was tried and dropped: its height grows with the number of needs.)

## 2026-12-12 — NGO drives: stories on phones, one row on tablets

- `NewHomeClosing.tsx`: phones (< 768) get `DriveStories`: one 4:5 photo card per drive (up to 6), Instagram-style segmented bars that fill over 5.2 s and auto-advance while the card is on screen; the photo blooms from black-and-white into colour and slowly zooms; title, tagline, pledged-of bar, supporters, category and a Pledge link over a dark gradient. Tap the right two-thirds for next, the left third for previous; press and hold pauses. Reduced motion: no autoplay or zoom. Section ~770px on a phone (was ~1,820). The card grid is hidden on phones; tablets show the cards in one row (3 / 2 / 1 columns by count) with a smaller title and a one-line footer. Desktop unchanged. Shared `driveFacts` helper.
- Tablet drive cards: the supporters line is "♥ 41" / "Be the first" below lg (full words from lg), so the footer fits one line beside the category tag.
- Phones, final (same day, owner picked "Polaroid pile" after stories and accordion strips were rejected): `DrivePile` / `Print` in `NewHomeClosing.tsx`. Up to 4 drives as Polaroid prints on the cream page (white border, tape on the top print, warm cast), loosely piled at different angles; the drive name handwritten (Caveat, the hero face) on the lip above a thin green pledged line and "64/150 blankets". Flick the top print (80px or 500px/s) or use the arrows: it tilts with the finger and slides to the bottom of the pile. Under the pile: supporters, category and a green Pledge link for the top print; dots; a one-time nudge on first view. Section ~820px on a phone. Reduced motion: plain swaps. The stories and strips code is removed.
- Reverted (same day, owner): the Polaroid pile looked too much like "Where does my support go?" just below it, so phones are back on the first version, `DriveStories` (stories with segmented bars, bloom-to-colour photo, tap / hold). Pile code and its Caveat import removed.

## 2026-12-12 — "Meet our team" as an orbit

- `HomeTeam.tsx` + new `HomeTeam.module.css` (all widths; the component is shared by the desktop and phone trees). The five members ride a slowly turning dashed ring (90 s a turn, faces counter-rotate to stay upright, black-and-white until active or hovered); the person in focus is large and in colour in the centre, with their name in big serif beside the orbit (desktop, with "04 / 05") or under it (phones). Autoplay every 4.2 s while on screen, with a thin accent ring round the centre photo as the timer; tapping or hovering a face brings that person forward and stops the autoplay. `TEAM` gains `focus` ("x% y%") and `zoom` per member so every face is cropped to the same scale (the photos are taken at different distances). Reduced motion: still ring, no autoplay. Dark-mode colours added (the old grid had none).
- Owner chose the filmstrip (of orbit / panels / filmstrip / deck, built side by side): `HomeTeam.tsx` is now full portrait cards, slightly tilted, drifting in an endless strip (38 s loop, team twice over, copy aria-hidden), names and roles under each; hover or touch pauses; reduced motion still. `focus` per member keeps them framed. The orbit, its CSS module and the temporary `TeamVariants.tsx` / `?team=` switch are removed.

## 2026-12-12 — Phone spacing pass and "Take action"

- Phones only. `styles.css`: on the home page `.ck-m-section` bottom pad 2.5rem (was dock height, ~80px, which stacked into dead space under the gallery and founder note). `give.module.css`: Donate hill 40px and tighter body, campaigns 44px; NGO drives `py-10` and final CTA `pb-10` below sm; team `py-12` below sm. Page ~470px shorter on a 390px phone; section joins ~80-130px (was up to ~250px). "Take action" (`.vol`, <= 760px): the six loose corner bubbles become one row of five overlapping round photos (78px) above the words, 36px padding (was 150px), smaller heading; 457px tall (was 648px). Desktop unchanged.
- "Take action" on phones (owner pick of 5 formats, same day): `VolunteerPhone.tsx`, two rows of drive photos drifting in opposite directions (26 s / 30 s loops, reduced motion still) above the chip, heading, text, Volunteer now and Learn more. Shown below 761px; `HomeVolunteer` keeps the floating-bubble section from 761px. The faces-row CSS, `VolunteerVariants.tsx` and the `?vol=` switch are removed.
- Fix (2026-12-14): the filmstrip is phones only (< 768px); tablet and desktop render the five-column grid from staging unchanged (dark-mode text colours added).

## 2026-12-14 — Fundraisers and reviews: demo data in dev, phone layout

- `HomeFundraiserStories.tsx` and `NewHomeStories.tsx`: with nothing live, development shows 7 sample fundraisers / 7 sample reviews (`PREVIEW_FUNDRAISERS`, `PREVIEW_REVIEWS`); never on staging or production (NODE_ENV check), like NewHomeDrives. Fundraisers now load up to 7.
- Phones (< 640px): fundraisers get the compact header (chip and "See all" on one line), rows as white rounded cards with a round photo thumbnail and a thin progress line, a 16:9 photo in the open row, five rows (the rest behind "See all"); ~976px (was ~1,545). Reviews: smaller rating (64px), tighter spacing, rounded cards with a soft shadow; ~589px. Desktop unchanged.

## 2026-12-14 — One heading style for every home section on phones

- `styles.css` (< 768px, `.ck-home-page section h2`): every section heading is Plus Jakarta Sans 800, ~28px, -0.03em, left-aligned, no serif/italic accents (accent colour kept); the element right above it becomes one accent pill label (light on the Contact photo). Was five fonts at 20-53px, half centred. Phone-only labels added where missing: "How it works", "Where your support goes" (gallery, whose stacked title now flows on one line), "Get started" (final CTA). Founder note eyebrow restyled to the pill (`FoundersNoteMobile.module.css`). Credits (all widths): "The people behind CauseKind" named two organisations, so it is now label "Our partners" + heading "Made possible by"; the team keeps "The people behind CauseKind". Font chosen with the ui-ux-pro-max skill: it suggested rounded friendly faces for charities; kept the already-loaded Plus Jakarta Sans (same warm, rounded character; the site uses one font pair).

## 2026-12-14 — "An initiative by Sahas Charitable Trust" on phones

- `SahasByline.tsx` (new, mounted in HomeClient for every home): below 768px a byline under the header, warm accent band, Sahas logo on a white disc, "An initiative by **Sahas Charitable Trust**"; shown at the top and on scroll up, hidden while scrolling down; a light sheen crosses it each time it returns (not with reduced motion). Owner picked it from four built options (seal, moments, byline, page curl). `SahasInitiativeBadge` is now desktop/tablet only, so phones never show both.
- Byline: dark-mode band (accent mixed into #15100c); the phone hero gets 64px top padding so the band never covers its heading.

## 2026-12-14 — Dropdown opened when a finger only scrolled over it (phones)

- `components/ui/glide-select.tsx` (shared dropdown, used by the home Donate card, Contact us and other forms): the trigger opened on pointer-down, so a touch that started a scroll on it opened the menu. Touch and pen now open on a real tap (the click the browser fires only when the finger did not scroll); mouse keeps press-to-open (press-drag-release still picks). Checked with touch events on both home forms: scrolling over it leaves it closed, a tap opens it.

## 2026-12-14 — Touch hint on swipe/tap sections (phones)

- `components/home/SwipeHint.tsx` (owner picked the "pointer bubble" of six built styles): a tutorial hand in a white circle swings side to side ("Swipe to see more") or presses ("Tap to see the next"), once per section when half on screen, gone on the first touch of the area or after ~4 s, pointer-events none, z-index 300 so it sits above the Open needs coverflow tickets (z up to 100). Placed in What we do (deck), Open needs (coverflow), CauseKind campaigns (strip), Where does my support go (pile), NGO drives (stories, tap). `.deckStack, .flow` are position: relative for it. Phones only; none with reduced motion.
- Team filmstrip (phones) is swipeable (2026-12-14): a native sideways scroll over three copies of the team (starts on the middle one, jumps by one copy at the edges, so it never ends either way), drifting ~30 px/s on its own via requestAnimationFrame; a touch pauses the drift until 2.5 s after release; reduced motion: no drift. Adds the "Swipe to see more" hint. Tested with touch events: drifts 61 px in 2 s, a swipe moved it 324 px, no drift while just released.
- Where does my support go (phones, 2026-12-14): numbers removed under the photo pile (the "01 ·" before the category and the 01-06 index); the index keeps its tappable lines.
- Swipe hint now plays every time its section comes into view (owner, 2026-12-14), not just once per visit; still hidden on touch or after ~4 s, re-armed when the section leaves the view.
- Hero (phones, 2026-12-14): "Small Help Big Change" note moved up (top -7%, -9% below 375px) so it no longer sits on the hands.
- Hero "Our top givers" (phones, 2026-12-14): `CommunityGiving.tsx` opens the Top donors card by itself each time the pill comes into view (80% visible), keeps it 3 s, then folds it back; touching the card keeps it open; not with reduced motion; desktop unchanged (click to open).
- Top givers card fix (2026-12-14): the shared-layout morph (layoutId) scaled the pill text and the three photos up for a moment before the card content showed, and the list only loaded on open. Now the pill fades out and the card pops from its bottom-right corner (scale + fade); the list loads as soon as the pill is in view, so the card opens already filled. Applies on desktop clicks too.
- Top givers (phones, 2026-12-14): loops while the pill is on screen: open 3 s, closed 2 s, again; a touch on the card stops the loop and keeps it open; leaving the view closes it. Checked: open/closed timeline 3 s / 2 s over 11 s.
- "See how it works" guest heading (2026-12-14, owner: everyday wording): "Giving is easy. Here's how." / "Give money or give things you don't use. Just a few simple steps." (was "See how your help works" / "Give money or give items. Watch how each one works."). Donor and donee headings unchanged.
- Swipe hint (2026-12-14): loops while its section is on screen, 3 s shown / 2 s hidden; a touch of the swipe area stops it until the section leaves the view and comes back. Checked with touch: repeats while in view; after a swipe on the deck it stays hidden.
- Swipe hint (2026-12-14, owner): a swipe no longer stops it for the visit; a touch hides it and it resumes the 3 s / 2 s loop 3 s after the last touch while the section stays on screen.

- Donate card one-time / monthly (2026-12-14, owner picked option 2 of five): `give/OftenSwitch.tsx`, a segmented pill "One-time | Monthly" with a sliding white thumb, one line at every width (the old switch wrapped "Monthly support" to a second line on phones). Old `.often*` styles removed.

- Donate card one-time / monthly (2026-12-14, owner picked option 2 of five): `give/OftenSwitch.tsx`, a segmented pill "One-time | Monthly" with a sliding white thumb, one line at every width (the old switch wrapped "Monthly support" to a second line on phones). Old `.often*` styles removed.
- CauseKind campaigns strip: auto-advance every 3 s (was 5 s), owner 2026-12-14.

## 2026-12-14 — Monthly pledge page + checkout; three mobile fixes
- Fixes: phone Take action buttons centred (`VolunteerPhone.tsx`); Contact "Send message" one line, full width on phones, reply note centred (`give.module.css`); How-it-works step 1 photo moved to `public/images/phone-demo/college-fees.webp` (the old path had spaces/parentheses that broke next/image on staging).
- New `/monthly-pledge` (hero photo + two-field form, Why monthly, 8 cause cards with photo placeholders, impact line) and `/monthly-pledge/checkout?cause=&amount=` in `src/features/monthly-pledge/`.
- Uses the existing monthly autopay (`monthlyGifts.start`, Razorpay subscription). Causes map to live Sahas money campaigns by words, or exactly by the campaign's admin category (cause title or slug). A cause with no open campaign shows "Opening soon" and can't be paid.
- Success is shown only after the server reports the gift ACTIVE (polled); otherwise "waiting for your bank". No tip (backend has none); pincode is appended to the address.
- Card photos: set `image` per cause in `causes.ts`.
- Cause card photos (owner, 2026-12-14): `public/images/monthly-pledge/<cause>.webp`, 1200x675. Unsplash: education 2eMemvByB-8, elderly pGTbRzGrf-E, homelessness XGMtwa-zc3s, animals lfTTzzgwii4. Pexels: healthcare 37019500, child protection 1339417. Food: photo supplied by the owner (2026-12-14). Disability: the site's own `IMG on Home/(4).webp`.
- Support CauseKind on monthly pledges (2026-12-14): checkout picker No thanks / 5 / 10 (default) / 15% / Other, added on top. Backend: `monthly_gifts.platform_tip` (V165), plan = gift + support, each charge split by `DonationService.monthlySplit` so only the gift reaches the campaign and `totalGiven`; the support lands in `donations.platform_tip`.
- Monthly pledge impact messaging (2026-12-15): all cause/amount copy lives in `features/monthly-pledge/causeStories.ts` (headline, message, 3-step journey, ₹1,000/₹3,000/₹5,000 bands with 3 support items each, who benefits, why monthly, checkout line, thanks, optional caveat). Custom amounts use the lower band (`bandFor`). Copy is qualitative by rule: impact quantities appear only from `VERIFIED_IMPACT` (NGO, unit cost, period, programme, source, date), empty today; `causeStories.test.ts` fails on digits or guilt/urgency words in copy. UI in `ImpactStory.tsx`: `ImpactExplorer` section under the hero (shares cause + amount with the hero via `PledgeLanding.tsx`), `ImpactCard` (also compact in the checkout summary), `Journey`, `OverTime` (3/6/12-month sums only). Checkout: cause line under the title, thanks line under the amount, confirmation shows cause, amounts, status (ACTIVE with chargesCount 0 = autopay set up, not yet charged), reference `CK-MG-<id>`, how to pause/stop. Exit prompt copy is appreciative ("Finish my pledge" / "Not now").
- Monthly pledge rework (2026-12-15, owner): the "See what your monthly support can do" section and the hero impact line were removed; /monthly-pledge is back to hero + why + missions. The emotional layer lives only on the checkout: `CauseBanner` (cause photo, headline, checkout line, 3-step journey) and `ImpactTiles` (band title + three Phosphor duotone illustrations from `react-icons/pi`) in `ImpactStory.tsx`; handwritten (Caveat) thank-you line; summary restyled as a ticket. Counts like "helps 3 children" render from `VERIFIED_IMPACT` only, still empty.
- Checkout impact tiles use 3D object pictures (2026-12-15): `public/images/monthly-pledge/items/*.webp` (256px) are Microsoft Fluent Emoji 3D (github.com/microsoft/fluentui-emoji, MIT licence). Each support item in `causeStories.ts` names its picture (`art`); a test checks every file exists.
- Checkout secure palette (2026-12-15): `.secure` on the checkout wrapper swaps the accent to forest green #1e6b50 with sage wash; orange stays on the "Most impactful" tag; trust row under the Pledge button; Razorpay theme green.
- Live donation tape removed (2026-12-15): `LiveDonationTape` is no longer rendered under the header in `app/[locale]/layout.tsx` (component file kept).
- Fundraiser pages (2026-12-15): `/fundraisers/[id]` is a full-width "poster + bento" layout in the green secure palette (`features/fundraising/detail.module.css`), one-tap amounts carried to the donate page as `?amount=`. Donate steps (`donate.module.css`): presets fill the ₹ box, amount capped at what is left (typing and links), Support CauseKind 5/10/15%/Other (Other follows 5% until typed, capped at the donation, no "No thanks"), Continue disabled until valid, review ticket, `LeavePrompt` on back/any link. Covers for fundraisers 45/46 point at `public/images/fundraisers/*` (shared DB, backup in D:\causekind\db-backups).
- CauseKind Campaigns / Sahas (2026-12-15): non-Santa campaign pages use `features/sahas/SahasCampaignPoster.tsx` (banner, green donate card with `SahasQuickDonate`, bento tiles; no jump bar). `SahasDonateForm` gets the same caps, % support, green palette, step bar, rolling totals, two-column page with review ticket; `SahasDonateDialog` asks before ✕/Escape/outside/back (not for "Open the full campaign page"). Secret Santa keeps its own look. Covers for campaigns 42/43 point at `public/images/campaigns/*`.
- Donor pledge page (2026-12-29, owner): "Manage pledge" opens a panel in place on `/monthly-giving/[id]`; `/manage` links open the same page with it open. Receipts lists each payment with certificate / 80G links from `GET /api/v1/monthly-gifts/{id}/payments` (release the backend first). Homelessness and child protection photos are now 2400x1350. Food is the Sahas volunteers serving rice (1600x1200) and disability is `IMG on Home/(4).webp` (2400x1350), owner's choice. The education, elderly, animals and healthcare photos in use are not the ones named above; no larger originals were found.
- Super admin Users table (2026-12-29, owner): new WhatsApp column (`WhatsAppUserCell`): one short status, the latest of OTP, number verified, messaged us, registered or the current step, plus the last message time; refreshes every 10 seconds. From `whatsappInfo` on `GET /api/v1/super-admin/directory`; a dash while the backend is older. Replaces the small "WhatsApp" badge under Role.
- Monthly pledge minimum (2026-12-29, owner): ₹50 instead of ₹10 on the pledge pages, the home Donate box (Monthly) and the admin form; the backend refuses less (`MonthlyGiftService.MIN`). Smaller pledges already running are not changed.
- Admin sidebar (2026-12-30, owner): WhatsApp and CRM have an icon that opens their full page (`/whatsapp-admin`, `/crm`) in a new browser tab (`newTabHref` on `StaffNavItem`). Clicking the name still opens the section inside the console.
- Home top donors and WhatsApp button (2026-12-30, owner): the Top donors card also counts donations made straight to Sahas Charitable Trust (backend; donors from before the anonymous box of 2026-11-05 show as "Anonymous"). The round support button is now a green WhatsApp link (`https://wa.me/917887890208?text=Hi`) on every page it was on; the "Get support" menu is gone, email and FAQ stay in the footer.
- WhatsApp admin Consent tab (2026-12-30, owner): a Name column (`name` on `GET /admin/whatsapp/consents`): account name, else the name typed while donating, else "~ " and the WhatsApp profile name. Shows "No name" while the backend is older.
- Sign-up with an email from WhatsApp (2026-12-30, owner): when `POST /auth/register/initiate` answers 400 with `code: "WHATSAPP_ACCOUNT"`, the register page shows `WhatsAppAccountFound`: "You already have an account from WhatsApp" and "Set a password" (the usual reset link; the first login then asks for a WhatsApp code). Texts in English, Hindi and Marathi. An older backend sends no code: the usual "already exists" message.
- WhatsApp admin Templates (2026-12-30, owner): a live phone preview (`WhatsAppTemplatePreview`) beside the New / Edit template form and inside an opened row, with the examples filled in, WhatsApp bold/italic, the picture or file on top and the buttons. The counts table also shows `verify_phone_code` (backend `WhatsAppLoginCodeStats`, from the 90-day chat history).
- Phone before login (2026-12-30, owner): `usePhoneCode` also handles `needsPhoneNumber`: at login (password and Google) an unverified person confirms or corrects the number (`PhoneNumberForm`, shared with `PhoneVerificationGate`), types the WhatsApp code and is only then signed in. The gate stays for sessions already open and opens again on 403 `PHONE_NOT_VERIFIED`. Backend switch `PHONE_VERIFICATION_ENFORCED`; turn it on only once this frontend is live.
- Super admin Donations and Money split (2026-12-30, owner): a monthly pledge payment is called "Monthly pledge", not "CauseKind campaign", with its own choice in the Source filter (backend `SuperAdminMoneyService.Kind.MONTHLY_PLEDGE`, set when the donation has a monthlyGiftId).
- Saved city (2026-12-31, owner): `lib/savedCity.ts` reads and writes the account's city for `/profile` and the NGO profile. WhatsApp saves only "Virar"; the profile page guessed the country from the browser and replaced it with "US" on any save. Now an untouched location is not sent, the country is not guessed, and a country alone is never saved.
- Super admin Users, WhatsApp column (2026-12-31, owner): "Number changed, not verified" when a proven number was replaced (backend `numberChanged`; an older backend sends nothing). The user timeline shows "Changed account details" with old and new values and "First login on the website" (backend `AccountChanges`), from this date on.
- WhatsApp campaign people list (2026-12-31, owner): a "Who they are" column (`WhatsAppCampaignPeople`): Donor, Donee, NGO, Guest (no account), Team or Representative, plus "Donated" for anyone who gave money or an item. The search finds these words too. From `kind` and `donated` on `POST /admin/whatsapp/campaigns/people` (backend `WhatsAppPeopleKinds`); the column is hidden while the backend is older.
