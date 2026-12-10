"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { Caveat } from "next/font/google";
import Image from "next/image";
import { ArrowRight, Box, HandHeart, Heart, Package, Play } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { DonateNowButton } from "@/components/donate/DonateNowButton";
import { getInKindStats } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import { RotatingText } from "@/components/ui/rotating-text";
import { CommunityGiving } from "./CommunityGiving";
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
  { href: "/drives", title: "NGO campaigns", detail: "Help an NGO collect items", image: "/images/ngo-stories/community-food-kits.webp", icon: Package, on: FEATURES.ngoDrives },
];

export function GuestHomeHero(_props: { isDonor: boolean }) {
  const locale = useLocale();
  const [verifiedHandovers, setVerifiedHandovers] = useState<number>();
  const visibleActions = actions.filter((a) => a.on);

  useEffect(() => {
    let active = true;
    getInKindStats()
      .then((stats) => {
        if (active && stats.verifiedHandovers > 0) setVerifiedHandovers(stats.verifiedHandovers);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  return (
    <section className={styles.hero} aria-labelledby="guest-home-heading">
      <div className={styles.intro}>
        <h1 id="guest-home-heading">
          <span className={styles.line}><LandingText>Give your</LandingText>{" "}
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
        </h1>
        <p className={styles.summary}>
          <LandingText>People share what they need, and we check each one. You give the item in person, they confirm it with a code, and you get a certificate. It is always free.</LandingText>
        </p>
        <div className={styles.buttons}>
          <DonateNowButton size="lg" className={styles.donate} />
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
          <img src="/images/causekind-helping-hands.webp" alt="" />
        </picture>
      </div>

      <div className={styles.cards}>
        {visibleActions.map(({ href, title, detail, image, icon: Icon }) => (
          <Link key={href} href={href} className={styles.card}>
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
      </div>
    </section>
  );
}
