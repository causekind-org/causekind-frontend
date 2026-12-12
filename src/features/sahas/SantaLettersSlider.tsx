"use client";

import { useEffect, useRef } from "react";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import { santaFonts } from "./santaFonts";
import { withAmount, type SantaLetter } from "./secretSantaLetters";
import { arrowLeftSvg, arrowRightSvg, postmarkSvg, sceneSvg, soundSvg, stampSvg, trainSvg } from "./secretSantaLettersArt";
import "./secretSantaLetters.css";

const raw = (html: string) => ({ __html: html });
/** Each child's video beside their letter to Santa, sliding round without an end. */
export function SecretSantaLetters({ letters, title, intro, donateHref }: {
  letters: SantaLetter[]; title: string | null; intro: string | null; donateHref: string | null;
}) {
  const ui = useUiText();
  const root = useRef<HTMLElement>(null);
  const n = letters.length;
  // A copy of the last letter sits before the first and a copy of the first after the last, so the slide never rewinds.
  const ring = n ? [letters[n - 1], ...letters, letters[0]] : [];

  useEffect(() => {
    const el = root.current;
    if (!el || !n) return;
    const off = new AbortController();
    const on = { signal: off.signal };
    const track = el.querySelector<HTMLElement>(".ckl-track")!;
    const cards = [...el.querySelectorAll<HTMLElement>(".ckl-card")];
    const vids = [...el.querySelectorAll<HTMLVideoElement>("video")];
    const sounds = [...el.querySelectorAll<HTMLButtonElement>(".ckl-snd")];
    const dots = [...el.querySelectorAll<HTMLButtonElement>(".ckl-dots button")];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cur = 1, shown = -1, sound = false, seen = false, timer = 0;

    const hop = (p: number) => { cur = p; track.scrollTo({ left: p * track.clientWidth, behavior: "instant" }); };
    const go = (i: number) => {
      let to = i;
      if (to > n + 1) { hop(1); to = 2; } else if (to < 0) { hop(n); to = n - 1; }
      track.scrollTo({ left: to * track.clientWidth, behavior: still ? "auto" : "smooth" });
    };
    const reading = () => !!document.activeElement?.closest(".ckl-let") && track.contains(document.activeElement);
    const next = () => {
      if (document.hidden || !seen) return;
      if (reading()) { vids[cur].play().catch(() => {}); return; }
      go(cur + 1);
    };
    const play = () => {
      const v = vids[cur];
      window.clearTimeout(timer);
      if (!seen || (still && !sound)) return;
      v.muted = !sound;
      v.play().catch(() => {
        v.muted = true;
        v.play().catch(() => { if (!still) timer = window.setTimeout(next, 8000); });
      });
    };
    const show = (i: number) => {
      if (i === shown) return;
      shown = i;
      vids.forEach((v, k) => { if (k !== i) v.pause(); v.preload = Math.abs(k - i) < 2 ? "metadata" : v.preload; });
      vids[i].currentTime = 0;
      play();
    };
    const paint = () => {
      const W = track.clientWidth || 1, x = track.scrollLeft / W, p = Math.round(x);
      const home = Math.abs(track.scrollLeft - p * W) < 2;
      if (home && (p === 0 || p === n + 1)) { hop(p ? 1 : n); paint(); return; }
      cur = Math.max(0, Math.min(n + 1, p));
      if (home) show(cur);
      const real = (cur - 1 + n) % n;
      dots.forEach((d, i) => d.setAttribute("aria-current", String(i === real)));
      el.style.setProperty("--x", (4 * Math.sin(((x - 1) / n) * 2 * Math.PI)).toFixed(3));
      if (!still) cards.forEach((c, i) => {
        const t = Math.max(-1, Math.min(1, i - x));
        c.style.transform = Math.abs(t) < 0.002 ? "none" : `rotateY(${t * -38}deg) rotate(${t * 5}deg) scale(${1 - Math.abs(t) * 0.12})`;
      });
    };

    track.addEventListener("scroll", paint, { passive: true, signal: off.signal });
    dots.forEach((d, i) => d.addEventListener("click", () => go(i + 1), on));
    el.querySelector(".ckl-prev")!.addEventListener("click", () => go(cur - 1), on);
    el.querySelector(".ckl-next")!.addEventListener("click", () => go(cur + 1), on);
    el.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      go(cur + (e.key === "ArrowRight" ? 1 : -1));
    }, on);
    sounds.forEach((b) => b.addEventListener("click", () => {
      sound = !sound;
      sounds.forEach((s) => s.setAttribute("aria-pressed", String(sound)));
      vids.forEach((v) => { v.muted = !sound; });
      if (sound) { vids[cur].currentTime = 0; play(); }
    }, on));
    vids.forEach((v, i) => {
      v.muted = true;
      v.addEventListener("ended", () => { if (i === cur && !still) next(); }, on);
      v.addEventListener("click", () => { if (v.paused) v.play().catch(() => {}); else v.pause(); }, on);
    });

    const size = new ResizeObserver(() => { hop(cur); paint(); });
    size.observe(track);
    // Videos wait until the section is on screen, and stop when it is scrolled past.
    const view = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen) play(); else { window.clearTimeout(timer); vids.forEach((v) => v.pause()); }
    }, { threshold: 0.35 });
    view.observe(track);
    hop(1); paint();
    return () => { off.abort(); size.disconnect(); view.disconnect(); window.clearTimeout(timer); };
  }, [n]);

  if (!n) return null;
  return (
    <section ref={root} dir="ltr" className={`ckl-sky ${santaFonts}`}>
      <svg className="ckl-scene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden dangerouslySetInnerHTML={raw(sceneSvg)} />
      {/* The same snow as the top section. */}
      <div className="ck-santa-snow" aria-hidden />
      <div className="ckl-rail" />
      <div aria-hidden dangerouslySetInnerHTML={raw(trainSvg)} />
      <div className="ckl-head">
        {title && <h2>{title}</h2>}
        {intro && <p>{intro}</p>}
      </div>
      <div className="ckl-stage">
        <button type="button" className="ckl-arr ckl-prev" aria-label={ui("Previous")} dangerouslySetInnerHTML={raw(arrowLeftSvg)} />
        <div className="ckl-track" tabIndex={0} role="region" aria-label={title ?? ui("Letters to Santa")}>
          {ring.map((l, i) => {
            const copy = i === 0 || i === n + 1;
            const nth = letters.slice(0, letters.indexOf(l)).filter((o) => o.gift === l.gift).length;
            return (
              <div key={i} className="ckl-slide" inert={copy} aria-hidden={copy || undefined}>
                <div className="ckl-card"><div className="ckl-in">
                  <div className="ckl-vw">
                    <video className="ckl-pic" src={`${l.url}#t=0.1`} muted playsInline preload="none" aria-label={l.alt || undefined} />
                    <button type="button" className="ckl-snd" aria-pressed="false" aria-label={ui("Sound")} dangerouslySetInnerHTML={raw(soundSvg)} />
                  </div>
                  <div className="ckl-let">
                    <p className="ckl-to"><UiText>Dear Santa,</UiText></p>
                    <div className="ckl-slot"><div className="ckl-stamp" dangerouslySetInnerHTML={raw(stampSvg(l.gift, `s${i}`, nth, l.price.replace(/[^₹\w ,.]/g, "")))} /></div>
                    <div aria-hidden dangerouslySetInnerHTML={raw(postmarkSvg)} />
                    <p className="ckl-iw"><UiText>I want</UiText></p>
                    <p className="ckl-wish">{l.wish}</p>
                    {l.said && <blockquote className="ckl-quote ck-user-text">“{l.said}”</blockquote>}
                    {l.note && <p className="ckl-note">{l.note}</p>}
                    {donateHref && <div className="ckl-act">
                      <Link href={withAmount(donateHref, l.price)} className="ckl-give"><UiText>Post it: donate</UiText></Link>
                      <span className="ckl-said"><UiText>Any amount helps.</UiText></span>
                    </div>}
                  </div>
                </div></div>
              </div>
            );
          })}
        </div>
        <button type="button" className="ckl-arr ckl-next" aria-label={ui("Next")} dangerouslySetInnerHTML={raw(arrowRightSvg)} />
      </div>
      <div className="ckl-bar"><div className="ckl-dots">
        {letters.map((l, i) => <button key={l.url} type="button" aria-label={`${ui("Letter")} ${i + 1}`} aria-current={i === 0} />)}
      </div></div>
    </section>
  );
}
