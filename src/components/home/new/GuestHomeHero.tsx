"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { Caveat } from "next/font/google";
import Image from "next/image";
import { ArrowRight, BookOpen, Box, HandHeart, Heart, Home, Package, Play, Shirt } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { DonateNowButton } from "@/components/donate/DonateNowButton";
import { getInKindStats } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import { RotatingText } from "@/components/ui/rotating-text";
import { CommunityGiving } from "./CommunityGiving";
import { XmasGiftTag, XmasToLine } from "@/components/home/christmas/XmasDecor";
import styles from "./GuestHomeHero.module.css";

const handwritten = Caveat({ subsets: ["latin"], weight: "400", display: "swap" });

const HERO_ITEMS = ["books", "clothes", "school bags", "toys", "shoes"];


const communityPhotos = [
  { src: "/images/causekind-hero-child.webp", position: "69% 29%" },
  { src: "/images/ngo-stories/old-age-home-visit.webp", position: "51% 40%" },
  { src: "/images/stories/household.webp", position: "58% 38%" },
];

// Hero cards (owner, 2026-12-09): the three ways to give money or items together.
// Each card shows only while its feature is on, so no card leads to a 404.
const actions = [
  { href: "/fundraisers", title: "Fundraisers", detail: "Help one person's need", image: "/images/ngo-stories/book-donation-drive.webp", icon: HandHeart, on: FEATURES.fundraising },
  { href: "/sahas", title: "CauseKind campaigns", detail: "Food, school and relief help", image: "/local_handover.webp", icon: Box, on: FEATURES.sahas },
  { href: "/requests?type=ngos", title: "NGO campaigns", detail: "Help an NGO collect items", image: "/images/ngo-stories/community-food-kits.webp", icon: Package, on: FEATURES.ngoDrives },
];

// Donees ask for things, so their cards show what they can ask for (owner, 2026-12-10).
const doneeCards = [
  { href: "/requests", title: "Education", detail: "Books, bags and laptops", image: "/images/stories/education.webp", icon: BookOpen },
  { href: "/requests", title: "Clothing", detail: "Warm clothes for every season", image: "/images/stories/clothing.webp", icon: Shirt },
  { href: "/requests", title: "Household", detail: "Things that make a home", image: "/images/stories/household.webp", icon: Home },
];

/** One hero for guests, donors and donees. Donees get their own words, cards and navy colour. */
export function GuestHomeHero({ isDonee = false, openNeeds = 0 }: { isDonee?: boolean; openNeeds?: number }) {
  const locale = useLocale();
  const [verifiedHandovers, setVerifiedHandovers] = useState<number>();
  const visibleActions = isDonee ? doneeCards : actions.filter((a) => a.on);

  useEffect(() => {
    if (isDonee) return;
    let active = true;
    getInKindStats()
      .then((stats) => {
        if (active && stats.verifiedHandovers > 0) setVerifiedHandovers(stats.verifiedHandovers);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [isDonee]);

  return (
    <section className={`${styles.hero}${isDonee ? ` ${styles.donee}` : ""}`} aria-labelledby="guest-home-heading">
      <div className={styles.intro} data-xsnow>
        {!isDonee && <XmasToLine font={handwritten.className} />}
        <h1 id="guest-home-heading">
          {isDonee ? <>
            <LandingText>The things you need are</LandingText>
            <em><LandingText>nearby.</LandingText></em>
          </> : <>
          <span className={styles.line}><LandingText>Donate your</LandingText>{" "}
            <RotatingText
              texts={HERO_ITEMS}
              effect="slide"
              direction="up"
              highlight
              highlightColor="var(--orange)"
              style={{ color: "#fff" }}
              staggerFrom="last"
              staggerDuration={0.02}
              rotationInterval={2600}
              mainClassName="inline-flex align-baseline"
              splitLevelClassName="overflow-hidden pb-[0.12em]"
            />
          </span>
          <em><LandingText>to people near you who need them.</LandingText></em>
          </>}
        </h1>
        <p className={styles.summary}>
          {isDonee
            ? <LandingText>Post what you need. Our team checks it once, and a donor near you offers it. Free, always.</LandingText>
            : <LandingText>People across India share what they need, and we check each one. Donate clothes, books and other old things in person: they confirm it with a code, and you get a certificate. It is always free.</LandingText>}
        </p>
        <div className={styles.buttons} data-xsnow-area>
          {isDonee ? (
            <Link href="/requests/new" className={styles.ask}><LandingText>Post a need</LandingText><ArrowRight size={17} aria-hidden="true" /></Link>
          ) : <DonateNowButton size="lg" className={styles.donate} href={FEATURES.sahas ? "/sahas" : undefined} direct={FEATURES.sahas} />}
          {!isDonee && FEATURES.sahas && (
            <Link href="/monthly-pledge" className={styles.pledge}>
              <LandingText>Pledge monthly for a cause</LandingText>
            </Link>
          )}
          <a href="#how-it-works" className={styles.walkthrough}>
            <span><Play size={16} fill="currentColor" aria-hidden="true" /></span>
            <LandingText>See how it works</LandingText>
          </a>
        </div>
      </div>

      <div className={styles.art} aria-hidden="true">
        {/* Desktop: two hands meet and hold, once (owner's clip, 2026-12-10). Reduced motion gets its
            last frame; phones and tablets keep the light still photo. */}
        <picture>
          <source media="(min-width: 1100px) and (prefers-reduced-motion: no-preference)" srcSet="/images/causekind-hands-meet.webp" />
          <source media="(min-width: 1100px)" srcSet="/images/causekind-hands-held.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element -- next/image would strip the animation */}
          {/* High priority: the hero picture is the largest element on phones (LCP). */}
          <img src="/images/causekind-helping-hands.webp" alt="" fetchPriority="high" />
        </picture>
      </div>

      <div className={styles.cards} data-xsnow-area>
        {visibleActions.map(({ href, title, detail, image, icon: Icon }) => (
          <Link key={title} href={href} className={styles.card}>
            <div className={styles.cardPhoto}>
              <Image src={image} alt="" fill sizes="(min-width: 768px) 170px, (min-width: 520px) 30vw, 112px" />
            </div>
            <div className={styles.cardBody}>
              <span className={styles.cardIcon}><Icon size={19} aria-hidden="true" /></span>
              <strong><LandingText>{title}</LandingText></strong>
              <small><LandingText>{detail}</LandingText></small>
              <ArrowRight className={styles.cardArrow} size={16} aria-hidden="true" />
            </div>
          </Link>
        ))}
      </div>

      <div className={styles.categories}>
        <p className={`${styles.note} ${handwritten.className}`}>
          <span><LandingText>Small</LandingText>{" "}</span>
          <span><LandingText>Help</LandingText>{" "}</span>
          <span><LandingText>Big</LandingText>{" "}</span>
          <span><LandingText>Change</LandingText></span>
          <Heart size={25} strokeWidth={1.5} aria-hidden="true" />
        </p>
        {isDonee ? openNeeds > 0 && (
          <Link href="/requests" className={styles.proof}>
            <div className={styles.portraits} aria-hidden="true">
              {doneeCards.map(({ image }) => (
                <span key={image}><Image src={image} alt="" fill sizes="44px" /></span>
              ))}
            </div>
            <div>
              <strong>{openNeeds.toLocaleString(locale)}</strong>
              <small><LandingText>checked needs open</LandingText></small>
            </div>
          </Link>
        ) : (
        <CommunityGiving>
          <div className={styles.portraits} aria-hidden="true">
            {communityPhotos.map(({ src, position }) => (
              <span key={src}>
                <Image src={src} alt="" fill sizes="44px" style={{ objectPosition: position }} />
              </span>
            ))}
          </div>
          <div>
            {verifiedHandovers === undefined ? (
              <strong className={styles.communityLabel}><LandingText>Our top givers</LandingText></strong>
            ) : <>
              <strong>{verifiedHandovers.toLocaleString(locale)}</strong>
              <small><LandingText>Verified handovers</LandingText></small>
            </>}
          </div>
        </CommunityGiving>
        )}
      </div>
      {!isDonee && <XmasGiftTag tagFont={handwritten.className} />}
    </section>
  );
}
