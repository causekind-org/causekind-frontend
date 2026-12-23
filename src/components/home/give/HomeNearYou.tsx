"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, LoaderCircle, LocateFixed, MapPin } from "lucide-react";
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
            <label htmlFor={selectId} className="sr-only">{t("chooseCity")}</label>
            <select id={selectId} className={s.select} value="" onChange={(e) => choose(e.target.value || null)}>
              <option value="">{t("chooseCity")}</option>
              {CITY_PAGES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              <option value={ELSEWHERE}>{t("otherCity")}</option>
            </select>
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
