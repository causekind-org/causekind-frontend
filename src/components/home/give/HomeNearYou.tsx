"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, ChevronDown, LoaderCircle, LocateFixed, MapPin } from "lucide-react";
import Link from "@/components/AppLink";
import type { PublicItemRequest } from "@/lib/api";
import { CITY_PAGES, cityBySlug, isInCity } from "@/lib/cityPages";
import { nearestCitySlug } from "@/lib/nearestCity";
import s from "./HomeNearYou.module.css";

const STORE = "ck-near-city";
/** Stored when the visitor is not near any city page. */
const ELSEWHERE = "elsewhere";

function remember(value: string | null) {
  try { if (value) localStorage.setItem(STORE, value); else localStorage.removeItem(STORE); } catch { /* private mode */ }
}

type Opt = { value: string; label: string };

/** Styled, keyboard-accessible city list (the native <select> popup cannot be styled). */
function CityPicker({ id, label, options, onPick }: { id: string; label: string; options: Opt[]; onPick: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    list.current?.focus();
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const close = () => { setOpen(false); button.current?.focus(); };
  const pick = (i: number) => { setOpen(false); onPick(options[i].value); };

  const onListKey = (e: React.KeyboardEvent) => {
    const last = options.length - 1;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(last, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(last); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(active); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(); }
  };

  return (
    <div ref={root} className={s.picker}>
      <button
        ref={button}
        type="button"
        id={id}
        className={s.select}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); } }}
      >
        {label}
        <ChevronDown size={18} aria-hidden="true" className={open ? s.chevUp : s.chev} />
      </button>
      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          aria-activedescendant={`${id}-o${active}`}
          data-lenis-prevent=""
          className={s.menu}
          onKeyDown={onListKey}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-o${i}`}
              data-i={i}
              role="option"
              aria-selected={i === active}
              className={i === active ? s.optActive : s.opt}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(i)}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * "See needs near you" (UI audit, 2026-12-19). Sits above the open needs board.
 * The browser asks for location only after the button is tapped. The position
 * is turned into the nearest city page here in the browser; only that city's
 * name is remembered, on this device.
 */
export function HomeNearYou({ requests }: { requests: PublicItemRequest[] }) {
  const t = useTranslations("nearYou");
  const [place, setPlace] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const headingId = useId();
  const selectId = useId();

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(STORE); } catch { /* private mode */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage exists only in the browser
    if (saved && (saved === ELSEWHERE || cityBySlug(saved))) setPlace(saved);
  }, []);

  const choose = (value: string | null) => { setPlace(value); setBlocked(false); remember(value); };

  const locate = () => {
    if (!navigator.geolocation) { setBlocked(true); return; }
    setLocating(true);
    setBlocked(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLocating(false); choose(nearestCitySlug(pos.coords.latitude, pos.coords.longitude) ?? ELSEWHERE); },
      () => { setLocating(false); setBlocked(true); },
      // City level is enough, so a quick, rough, cached position will do.
      { enableHighAccuracy: false, maximumAge: 300_000, timeout: 10_000 },
    );
  };

  const city = place && place !== ELSEWHERE ? cityBySlug(place) : undefined;
  const count = city ? requests.filter((r) => isInCity(city, r.city)).length : 0;

  return (
    <section aria-labelledby={headingId} className={s.wrap}>
      <div className={s.card}>
        <span className={s.icon} aria-hidden="true"><MapPin size={24} /></span>
        <div className={s.text} aria-live="polite">
          <h2 id={headingId}>
            {!place ? t("title") : count > 0 && city ? t("found", { count, city: city.name }) : t("none")}
          </h2>
          <p>
            {blocked ? t("blocked") : !place ? t("lead") : count > 0 ? t("foundLead") : t("noneLead")}
          </p>
        </div>

        {!place ? (
          <div className={s.actions}>
            <button type="button" className={s.main} onClick={locate} disabled={locating}>
              {locating ? <LoaderCircle size={18} className={s.spin} aria-hidden="true" /> : <LocateFixed size={18} aria-hidden="true" />}
              {locating ? t("finding") : t("useLocation")}
            </button>
            <CityPicker
              id={selectId}
              label={t("chooseCity")}
              options={[...CITY_PAGES.map((c) => ({ value: c.slug, label: c.name })), { value: ELSEWHERE, label: t("otherCity") }]}
              onPick={choose}
            />
          </div>
        ) : (
          <div className={s.actions}>
            {city && count > 0 ? (
              <Link href={`/requests/city/${city.slug}`} className={s.main}>{t("see")} <ArrowRight size={18} aria-hidden="true" /></Link>
            ) : (
              <>
                <Link href="/requests" className={s.main}>{t("allNeeds")} <ArrowRight size={18} aria-hidden="true" /></Link>
                <Link href="/sahas" className={s.plain}>{t("campaigns")}</Link>
              </>
            )}
            <button type="button" className={s.plain} onClick={() => choose(null)}>{t("change")}</button>
          </div>
        )}
      </div>
    </section>
  );
}
