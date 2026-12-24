"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Check, Mail } from "lucide-react";
import { GlideSelect } from "@/components/ui/glide-select";
import { LandingText, useLandingTranslation } from "@/components/LandingTranslation";
import { ApiError, contactForm, type ContactTopic } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import { EASE, line, lines } from "./bits";
import s from "./give.module.css";
import { XmasSnow } from "@/components/home/christmas/XmasDecor";

// Matches what CauseKind actually does; money topics show only while those features are on.
const ALL_TOPICS: { value: ContactTopic; label: string; on: boolean }[] = [
  { value: "GENERAL", label: "A general question", on: true },
  { value: "GIVE_ITEMS", label: "Giving items", on: true },
  { value: "REQUEST_ITEMS", label: "Asking for items I need", on: true },
  { value: "HANDOVER", label: "Pickup, handover or certificate", on: true },
  { value: "SAHAS", label: "CauseKind campaigns", on: FEATURES.sahas },
  { value: "MONTHLY", label: "Monthly giving", on: FEATURES.sahas },
  { value: "FUNDRAISERS", label: "Fundraisers", on: FEATURES.fundraising },
  { value: "PAYMENTS", label: "Payments, refunds or 80G receipts", on: FEATURES.sahas || FEATURES.fundraising },
  { value: "NGO", label: "NGO sign-up and drives", on: FEATURES.ngoRegistration || FEATURES.ngoDrives },
  { value: "VOLUNTEER", label: "Volunteering with CauseKind", on: true },
  { value: "ACCOUNT", label: "My account or login", on: true },
  { value: "OTHER", label: "Something else", on: true },
];
const TOPICS = ALL_TOPICS.filter((t) => t.on);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Last section of the home page: full-screen photo with a see-through contact form (owner, 2026-12-10). */
export function HomeContact() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<ContactTopic>("GENERAL");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // hidden; bots fill it
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const section = useRef<HTMLElement>(null);
  const reduced = !!useReducedMotion();
  const { scrollYProgress } = useScroll({ target: section, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduced ? ["0%", "0%"] : ["-6%", "6%"]);
  const nameLabel = useLandingTranslation("Your name");
  const emailLabel = useLandingTranslation("Your email");
  const topicLabel = useLandingTranslation("What is it about?");
  const messageLabel = useLandingTranslation("Your message");
  const topicNames = TOPICS.map((t) => t.label);

  // "Volunteer now" (HomeVolunteer) picks the Volunteering topic before scrolling here.
  useEffect(() => {
    const pick = (e: Event) => {
      const t = (e as CustomEvent<string>).detail;
      if (TOPICS.some((x) => x.value === t)) { setTopic(t as ContactTopic); setSent(false); }
    };
    window.addEventListener("ck:contact-topic", pick);
    return () => window.removeEventListener("ck:contact-topic", pick);
  }, []);

  const ok = name.trim().length > 1 && EMAIL.test(email.trim()) && message.trim().length >= 10;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true); setError(null);
    try {
      await contactForm.send({ name: name.trim(), email: email.trim(), topic, message: message.trim(), website });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "We couldn't send your message. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section ref={section} id="contact" className={`${s.root} ${s.help} ${s.contact}`} aria-labelledby="home-contact-h">
      <XmasSnow />
      <motion.div className={s.helpPhoto} style={{ y }}>
        <Image src="/images/causekind-hero-handoff.webp" alt="" fill sizes="100vw" />
      </motion.div>
      <motion.div className={s.helpInner} variants={lines} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.25 }}>
        <motion.span variants={line} className={s.helpChip}><LandingText>Contact us</LandingText></motion.span>
        <motion.h2 variants={line} id="home-contact-h"><LandingText>We are with you</LandingText><br /><LandingText>at every step</LandingText></motion.h2>

        <AnimatePresence mode="wait" initial={false}>
          {sent ? (
            <motion.div key="sent" className={`${s.helpForm} ${s.contactSent}`} role="status"
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
              <span className={s.contactTick} aria-hidden="true"><Check size={26} strokeWidth={3} /></span>
              <h3><LandingText>Thank you! We got your message.</LandingText></h3>
              <p><LandingText>We will reply to your email within 2 working days.</LandingText></p>
              <button type="button" className={s.white} onClick={() => { setSent(false); setMessage(""); }}><LandingText>Send another message</LandingText></button>
            </motion.div>
          ) : (
            <motion.form key="form" variants={lines} className={s.helpForm} onSubmit={submit} noValidate exit={{ opacity: 0, y: -10 }}>
              <motion.h3 variants={line}><LandingText>Ask us anything</LandingText></motion.h3>
              <motion.div variants={line} className={s.contactRow}>
                <label className={s.field}>
                  <span>{nameLabel}</span>
                  <span className={s.glass}><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} required /></span>
                </label>
                <label className={s.field}>
                  <span>{emailLabel}</span>
                  <span className={s.glass}><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} required /></span>
                </label>
              </motion.div>
              <motion.div variants={line} className={s.field}>
                <span>{topicLabel}</span>
                <span className={s.glass}>
                  <GlideSelect className={s.pickRoot} triggerClassName={s.pickTrigger} ariaLabel={topicLabel}
                    value={topic} onChange={(v) => setTopic(v as ContactTopic)}
                    options={TOPICS.map((t, i) => ({ value: t.value, label: topicNames[i] }))} />
                </span>
              </motion.div>
              <motion.label variants={line} className={s.field}>
                <span>{messageLabel}</span>
                <span className={`${s.glass} ${s.glassArea}`}>
                  <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={3000} required />
                </span>
              </motion.label>
              <input className={s.trap} tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
              {error && <p className={s.contactError} role="alert">{error}</p>}
              <motion.div variants={line} className={s.helpActions}>
                <button type="submit" className={`${s.white} ${ok && !busy ? "" : s.whiteOff}`} disabled={!ok || busy}>
                  <Mail size={18} aria-hidden="true" /> {busy ? <LandingText>Sending…</LandingText> : <LandingText>Send message</LandingText>}
                </button>
                <small><LandingText>We reply within 2 working days.</LandingText></small>
              </motion.div>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </section>
  );
}
