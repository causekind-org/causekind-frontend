"use client";

import { useEffect, useId, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";
import { LandingText, useLandingTranslation } from "@/components/LandingTranslation";
import { PRESETS, amountProblem, inr, parseAmount } from "./causes";
import p from "./pledgeSite.module.css";

/** A rupee figure that counts to its new value. */
export function Money({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(value);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    const from = last.current;
    last.current = value;
    if (!el || from === value) return;
    if (reduced) { el.textContent = inr(value); return; }
    const run = animate(from, value, { duration: 0.6, ease: [0.16, 1, 0.3, 1], onUpdate: (n) => { el.textContent = inr(Math.round(n)); } });
    return () => { run.stop(); el.textContent = inr(value); };
  }, [value, reduced]);
  // The first render owns the text; after that the effect does, so React never overwrites a running count.
  const [first] = useState(() => inr(value));
  return <><span ref={ref} aria-hidden="true">{first}</span><span className={p.sr}>{inr(value)}</span></>;
}

/** Three ready amounts and a box for any other. Reports null while the typed amount cannot be pledged. */
export function AmountPicker({ amount, presets = PRESETS, onChange }: { amount: number | null; presets?: readonly number[]; onChange: (amount: number | null) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const id = useId();
  const placeholder = useLandingTranslation("Other amount");
  const problem = typed ? amountProblem(parseAmount(typed)) : null;
  const type = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 6);
    setTyped(digits);
    const n = parseAmount(digits);
    onChange(amountProblem(n) ? null : n);
  };
  return (
    <div className={p.amounts}>
      <div className={p.presets} role="group" aria-label="Monthly amount">
        {presets.map((v) => (
          <button key={v} type="button" className={p.preset} aria-pressed={!typed && v === amount} onClick={() => { setTyped(null); onChange(v); }}>{inr(v)}</button>
        ))}
      </div>
      <label className={p.other} data-on={!!typed} data-bad={!!problem}>
        <span aria-hidden="true">₹</span>
        <span className={p.sr}><LandingText>Other amount</LandingText></span>
        <input inputMode="numeric" autoComplete="off" value={typed ?? ""} placeholder={placeholder} aria-invalid={!!problem}
          aria-describedby={problem ? `${id}-e` : undefined} onChange={(e) => type(e.target.value)} />
        <span className={p.otherUnit}><LandingText>a month</LandingText></span>
      </label>
      {problem && <p id={`${id}-e`} className={p.problem} role="alert"><LandingText>{problem}</LandingText></p>}
    </div>
  );
}

/** Twelve small marks and what the pledge comes to in a year. */
export function YearLine({ amount }: { amount: number | null }) {
  return (
    <div className={p.yearLine}>
      <span key={amount ?? 0} className={p.pips} aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 35}ms` }} />)}</span>
      <span><b><Money value={(amount ?? 0) * 12} /></b> <LandingText>given in one year</LandingText></span>
    </div>
  );
}

/** The year, one bar a month, each as tall as the total so far. Point at or tab to a month to read it. */
export function YearChart({ amount }: { amount: number }) {
  const [month, setMonth] = useState(12);
  return (
    <div className={p.chart} onPointerLeave={() => setMonth(12)}>
      <p className={p.chartTotal} aria-live="polite">
        <strong><Money value={amount * month} /></strong>
        <span>{month === 12 ? <LandingText>after one year</LandingText> : <><LandingText>after month</LandingText> {month}</>}</span>
      </p>
      <div className={p.bars}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" className={p.col} data-on={n <= month} aria-label={`Month ${n}: ${inr(amount * n)}`}
            onPointerEnter={() => setMonth(n)} onFocus={() => setMonth(n)} onClick={() => setMonth(n)}>
            <span style={{ height: `calc((100% - 30px) * ${n / 12})`, transitionDelay: `${n * 18}ms` }} /><em>{n}</em>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Faqs({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className={p.faqs}>
      {items.map((f) => (
        <details key={f.q}><summary><LandingText>{f.q}</LandingText></summary><p><LandingText>{f.a}</LandingText></p></details>
      ))}
    </div>
  );
}
