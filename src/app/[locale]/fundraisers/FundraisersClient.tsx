"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "@/components/AppLink";
import { FEATURES } from "@/lib/features";
import { fundraisers, type FundraiserCard, type FundraisingCategory } from "@/lib/api";
import { formatINR } from "@/features/fundraising/ui";
import { isIllustrativePhoto } from "@/features/fundraising/stagingPhotos";
import { UiText, useUiText } from "@/components/UiText";
import s from "@/features/fundraising/fundraising.module.css";
import { FundraiserStoryRotator } from "@/features/fundraising/FundraiserStoryRotator";

const ORANGE = "#E07032";
const EASE = [0.22, 1, 0.36, 1] as const;

const CATS: (FundraisingCategory | undefined)[] = [undefined, "MEDICAL", "EDUCATION", "EMERGENCY_HOUSEHOLD", "OTHER"];

/**
 * Category names for this public page. The shared CATEGORY_LABEL stays English
 * because the admin screens use it (admin wording is out of scope).
 */
function useFundraisingCategoryLabel() {
  const ui = useUiText();
  return (c: FundraisingCategory): string => ({
    MEDICAL: ui("Medical", "fundraising category"),
    EDUCATION: ui("Education", "fundraising category"),
    EMERGENCY_HOUSEHOLD: ui("Emergency help at home", "fundraising category"),
    OTHER: ui("Other", "fundraising category"),
  })[c];
}

/**
 * F21 — fundraiser discovery. Story-led layout (Option C, 2026-12-19): a dark hero
 * whose stories rotate through every live fundraiser, category tiles, the grid, then
 * three steps and the approved explainer. All live fundraisers load once; the
 * category filter runs on the client so the hero always rotates through all of them.
 */
export default function FundraisersPage({ intro }: { intro?: ReactNode } = {}) {
  const ui = useUiText();
  const t = useTranslations("fundraisersList");
  const locale = useLocale();
  const categoryLabel = useFundraisingCategoryLabel();
  // Same format as formatDate (day, short month, year), in the reader's language.
  const endDate = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const [cat, setCat] = useState<FundraisingCategory | undefined>(undefined);
  const [cards, setCards] = useState<FundraiserCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const reduce = useReducedMotion();

  const load = useCallback(() => {
    setCards(null); setFailed(false);
    fundraisers.live().then(setCards).catch(() => setFailed(true));
  }, []);
  useEffect(() => { if (FEATURES.fundraising) load(); }, [load]);

  if (!FEATURES.fundraising) {
    return <div className={`${s.root} ${s.publicTheme}`}><div className={`${s.wrap} ${s.wrapWide}`} style={{ paddingTop: 64 }}><h1 className={s.serif} style={{ fontSize: 28 }}><UiText>Fundraisers aren&apos;t available yet</UiText></h1></div></div>;
  }

  const term = q.trim().toLowerCase();
  const inCat = (cards ?? []).filter((c) => !cat || c.category === cat);
  const shown = inCat.filter((c) => !term || (c.title ?? "").toLowerCase().includes(term) || (c.location ?? "").toLowerCase().includes(term));

  const catHint: Record<FundraisingCategory, string> = {
    MEDICAL: ui("Treatment and surgery"),
    EDUCATION: ui("School and college fees"),
    EMERGENCY_HOUSEHOLD: ui("After a sudden loss at home"),
    OTHER: ui("Any other real need"),
  };

  return (
    <div className={`${s.root} ${s.publicTheme}`}>
      <section style={{ background: "#1c1917", color: "#f5f5f4" }}>
        <div className={`${s.wrap} ${s.wrapWide}`} style={{ paddingTop: 56, paddingBottom: 56, display: "flex", flexWrap: "wrap", gap: 48, alignItems: "center" }}>
          <div style={{ flex: "1 1 420px", display: "flex", flexDirection: "column", gap: 18 }}>
            <p style={{ fontSize: 13, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: ORANGE }}><UiText>Fundraisers</UiText></p>
            <h1 className={s.serif} style={{ fontSize: "clamp(38px, 6vw, 60px)", lineHeight: 1.05, color: "#fff" }}><UiText>Help one person, fully checked.</UiText></h1>
            <p style={{ fontSize: 18, lineHeight: 1.6, color: "#d6d3d1", maxWidth: 500 }}><UiText>Money for one person in need. Our team checks every fundraiser before anyone can see it.</UiText></p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <a href="#all-fundraisers"
                onClick={(e) => { e.preventDefault(); document.getElementById("all-fundraisers")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); }}
                style={{ background: ORANGE, color: "#1c1917", textDecoration: "none", padding: "14px 24px", borderRadius: 999, fontWeight: 700, minHeight: 48 }}><UiText>Browse fundraisers</UiText></a>
              <Link href="/fundraisers/my-donations" style={{ border: "1px solid #57534e", color: "#f5f5f4", textDecoration: "none", padding: "14px 24px", borderRadius: 999, fontWeight: 600, minHeight: 48 }}><UiText>Your fundraiser donations</UiText></Link>
            </div>
            <p className={s.small} style={{ color: "#a8a29e" }}>
              <UiText>Looking to give items instead?</UiText>{" "}
              <Link href="/requests" style={{ color: "#f5f5f4" }} className="underline underline-offset-2"><UiText>Donate items</UiText></Link>
              {" · "}
              <Link href="/fundraisers/reports" style={{ color: "#f5f5f4" }} className="underline underline-offset-2"><UiText>Your reports</UiText></Link>
            </p>
          </div>
          {cards && cards.length > 0 && <FundraiserStoryRotator cards={cards} categoryLabel={categoryLabel} />}
        </div>
      </section>

      <div id="all-fundraisers" className={`${s.wrap} ${s.wrapWide}`} style={{ paddingTop: 48, paddingBottom: 72, display: "flex", flexDirection: "column", gap: 28, scrollMarginTop: 80 }}>
        <nav aria-label={ui("Category")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          {CATS.map((c) => {
            const on = c === cat;
            return (
              <button key={c ?? "all"} type="button" aria-pressed={on} onClick={() => setCat(c)}
                style={{ textAlign: "left", padding: "16px 18px", borderRadius: 16, cursor: "pointer", font: "inherit", minHeight: 44,
                  border: on ? `2px solid ${ORANGE}` : "1px solid #e7e0d8", background: on ? "#fdf1ea" : "#fff", color: "#1f140c",
                  display: "flex", flexDirection: "column", gap: 4,
                  transition: "border-color .3s cubic-bezier(.22,1,.36,1), background-color .3s cubic-bezier(.22,1,.36,1), box-shadow .3s cubic-bezier(.22,1,.36,1)" }}>
                <strong style={{ fontSize: 16 }}>{c ? categoryLabel(c) : ui("All", "fundraising category")}</strong>
                <span className={s.small} style={{ color: "#57534e" }}>{c ? catHint[c] : ui("Every live fundraiser")}</span>
              </button>
            );
          })}
        </nav>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 14 }}>
          <h2 className={s.serif} style={{ fontSize: 32 }}>{cat ? categoryLabel(cat) : <UiText>All fundraisers</UiText>}</h2>
          <label style={{ display: "flex", flex: "0 1 380px", minWidth: 240 }}>
            <span style={{ position: "absolute", left: -9999 }}><UiText>Search fundraisers</UiText></span>
            <input className={s.in} placeholder={ui("Search by title or city")} value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>

        {failed ? (
          <div className={s.card} role="alert" style={{ padding: 16, borderColor: "#e9b8b3", display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
            <strong style={{ color: "#8f1d1d" }}><UiText>Couldn&apos;t load fundraisers</UiText></strong><p className={`${s.small} ${s.muted}`}><UiText>Check your connection.</UiText></p>
            <button type="button" className={`${s.btn} ${s.bs}`} onClick={load}><UiText>Try again</UiText></button>
          </div>
        ) : cards === null ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 20 }} aria-busy="true" aria-label={ui("Loading fundraisers")}>
            {[0, 1, 2].map((i) => <div key={i} className={s.card} style={{ height: 320, background: "#f3eee8" }} />)}
          </div>
        ) : shown.length === 0 ? (
          <div className={s.card} style={{ padding: 16 }}>
            <strong className={s.small}>{inCat.length === 0 && cards.length === 0 ? ui("No fundraisers yet") : ui("No matches")}</strong>
            <p className={`${s.small} ${s.muted}`}>{cards.length === 0 ? ui("There are no live fundraisers right now. You can still donate items.") : t("nothingMatches", { query: q })}</p>
            {cards.length === 0 ? <Link href="/requests" className={s.small}><UiText>Donate items</UiText></Link> : <button type="button" className={`${s.btn} ${s.bq}`} onClick={() => setQ("")}><UiText>Clear search</UiText></button>}
          </div>
        ) : (
          <motion.div layout={!reduce} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 20 }}>
            <AnimatePresence mode="popLayout" initial={false}>
            {shown.map((c) => {
              const pct = c.target ? Math.min(100, Math.round((c.raised / c.target) * 100)) : 0;
              return (
                <motion.div key={c.id} layout={!reduce}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                  transition={{ duration: reduce ? 0.15 : 0.45, ease: EASE }}
                  style={{ display: "flex" }}>
                <Link href={`/fundraisers/${c.id}`} className={s.card} style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", textDecoration: "none", color: "inherit" }}>
                  {c.coverUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={c.coverUrl} alt={c.coverAltText ?? ""} style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover" }} />
                    : <div style={{ aspectRatio: "16 / 9", background: "#e4dbd0" }} />}
                  <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                    {isIllustrativePhoto(c.coverUrl) && <span className={s.small}><UiText>Illustrative image</UiText></span>}
                    <span className={`${s.chip} ${s.cM}`} style={{ alignSelf: "flex-start" }}>{c.category ? categoryLabel(c.category) : ui("Fundraiser")}{c.location ? ` · ${c.location}` : ""}</span>
                    <h2 style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.3, color: "#1f140c" }}>{c.title}</h2>
                    {c.organiser && <p className={`${s.small} ${s.muted}`}>{t("byOrganiser", { organiser: c.organiser })}</p>}
                    <div className={s.prog} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t("progressLabel", { pct })}><span style={{ width: `${pct}%` }} /></div>
                    <p className={`${s.small} ${s.tabular}`} style={{ color: "#1f140c" }}>{t.rich("raisedOfTarget", { raised: formatINR(c.raised), target: formatINR(c.target), strong: (chunks) => <strong>{chunks}</strong> })}</p>
                    {c.endDate && <p className={`${s.small} ${s.muted}`}>{t("endsOn", { date: endDate(c.endDate) })}</p>}
                  </div>
                </Link>
                </motion.div>
              );
            })}
            </AnimatePresence>
          </motion.div>
        )}
        <ol aria-label={ui("How it works")} style={{ listStyle: "none", padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 24, borderTop: "1px solid #e7e0d8", paddingTop: 32, marginTop: 8 }}>
          {[ui("A person asks for help and sends papers that prove the need."), ui("Our team checks everything before the fundraiser goes live."), ui("You give. Only money that was really paid is counted.")].map((txt, k) => (
            <li key={k} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className={s.serif} style={{ fontSize: 28, color: ORANGE }} aria-hidden="true">{k + 1}</span>
              <p style={{ fontSize: 15, lineHeight: 1.55, color: "#44403c" }}>{txt}</p>
            </li>
          ))}
        </ol>
        {intro}
        <p className={`${s.muted} ${s.small}`}><UiText>Totals on cards count only payments our server has confirmed. No featured or paid placement.</UiText></p>
      </div>
    </div>
  );
}
