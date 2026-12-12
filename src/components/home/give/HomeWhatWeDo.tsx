"use client";

import type { CSSProperties } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { ArrowUpRight, Building2, Gift, HandCoins, HandHelping, MessageCircle, type LucideIcon } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { FEATURES } from "@/lib/features";
import { loginUrlFor } from "@/lib/safeRedirect";
import { EASE, SectionHead } from "./bits";
import s from "./give.module.css";

type Card = { href: string; icon: LucideIcon; title: string; text: string; photos?: string[]; foot: string[] };

const PHOTOS = ["/images/stories/education.webp", "/images/stories/clothing.webp", "/images/stories/household.webp"];

const give: Card = {
  href: "/requests", icon: Gift, title: "Give an item",
  text: "Have old clothes, books or toys you no longer use? Donate them in kind to someone near you and hand them over yourself.",
  photos: PHOTOS, foot: ["See what people need"],
};
const money: Card | null = FEATURES.fundraising
  ? { href: "/fundraisers", icon: HandCoins, title: "Give money", text: "Help one person pay for treatment, school fees or an urgent need. Our team checks each one.", foot: ["# Medical", "# School fees"] }
  : FEATURES.sahas
    ? { href: "/sahas", icon: HandCoins, title: "Give money", text: "Support food, school and relief help run by Sahas Charitable Trust.", foot: ["# Food", "# Relief"] }
    : null;

function cardsFor(audience: "guest" | "donor" | "donee"): Card[] {
  const isDonee = audience === "donee";
  const ask: Card = {
    href: isDonee ? "/requests/new" : loginUrlFor("/requests/new"),
    icon: HandHelping, title: isDonee ? "Ask for an item" : "Get help",
    text: "Tell us what you need. We check it once, and people near you can offer it. It is free.",
    photos: isDonee ? PHOTOS : undefined,
    foot: isDonee ? ["Post what you need"] : ["# Books", "# Clothes"],
  };
  const startFundraiser: Card | null = FEATURES.fundraising
    ? { href: "/fundraising/start", icon: HandCoins, title: "Start a fundraiser", text: "Need help with a hospital bill, fees or rent? Ask for money support. It is free to start.", foot: ["# Medical", "# School fees"] }
    : null;
  const talk: Card = { href: "/contact", icon: MessageCircle, title: "Talk to us", text: "Not sure what to do, or stuck somewhere? Our team will help you step by step.", foot: ["We are here for you"] };
  const ngo: Card | null = FEATURES.ngoDrives
    ? { href: "/drives", icon: Building2, title: "Help an NGO", text: "Checked NGOs collect many items for one cause. Give as much or as little as you can.", foot: ["# Food", "# School kits"] }
    : null;
  const cards = isDonee ? [ask, startFundraiser, talk] : audience === "donor" ? [give, money, ngo] : [give, money, ask];
  return cards.filter((c): c is Card => !!c);
}

/** "What we do": big cards. On hover the role colour washes in from the top. */
export function HomeWhatWeDo({ audience }: { audience: "guest" | "donor" | "donee" }) {
  const cards = cardsFor(audience);
  return (
    <section className={`${s.root} ${s.what}`} aria-labelledby="home-what-h">
      <SectionHead id="home-what-h" chip="What we do" link={{ href: "/about", label: "Learn more" }}>
        {audience === "donee"
          ? <><LandingText>Ask for what you need.</LandingText><br /><LandingText>We will help you get it.</LandingText></>
          : <><LandingText>Give what you can.</LandingText><br /><LandingText>Get what you need.</LandingText></>}
      </SectionHead>
      <div className={s.whatGrid} style={{ "--n": cards.length } as CSSProperties}>
        {cards.map((c, i) => (
          <motion.div key={c.title} initial={{ opacity: 0, y: 56 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.8, ease: EASE, delay: i * 0.1 }}>
            <Link href={c.href} className={s.whatCard}>
              <span className={s.whatIcon}><c.icon size={21} aria-hidden="true" /></span>
              <h3><LandingText>{c.title}</LandingText></h3>
              <p><LandingText>{c.text}</LandingText></p>
              <span className={s.whatFoot}>
                {c.photos && (
                  <span className={s.faces} aria-hidden="true">
                    {c.photos.map((p) => <span key={p}><Image src={p} alt="" fill sizes="48px" /></span>)}
                  </span>
                )}
                <span className={s.tags}>{c.foot.map((f) => <span key={f}><LandingText>{f}</LandingText></span>)}</span>
                <span className={s.ring}><ArrowUpRight size={19} aria-hidden="true" /></span>
              </span>
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
