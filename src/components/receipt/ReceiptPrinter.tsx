"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

/**
 * A thermal printer that prints a receipt, which the person can tear off.
 * Our own build (2026-12-08), modelled on the look of a till printer: a dark
 * printer slot, warm paper sliding out line by line, a zig-zag torn top edge,
 * monospace text, dashed rules and a barcode. Drag the paper up past the slot
 * (or press "Tear off") to tear it; onTear fires once.
 *
 * Content is passed in, so the same printer serves the item hand-over receipt
 * and the money-donation receipt. No dependencies beyond React.
 */

export type ReceiptRow = { label: string; value?: string; strong?: boolean; muted?: boolean };
export type ReceiptBlock =
  | { kind: "rows"; rows: ReceiptRow[] }
  | { kind: "rule" }
  | { kind: "text"; text: string; center?: boolean; strong?: boolean };

export type ReceiptPrinterProps = {
  title: string;
  subtitle?: string;
  blocks: ReceiptBlock[];
  footer?: string;
  /** Digits printed under the barcode; omit to hide the barcode. */
  barcode?: string;
  /** Paper width in px. */
  width?: number;
  /** Seconds the paper takes to print. */
  printSeconds?: number;
  /** The small status light on the printer. */
  lightColor?: string;
  tearable?: boolean;
  onTear?: () => void;
  className?: string;
  style?: CSSProperties;
};

/** A stable pseudo-barcode from the digits: bar widths 1–3px. */
function bars(code: string): number[] {
  const out: number[] = [];
  let seed = 0;
  for (const ch of code) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  for (let i = 0; i < 58; i++) {
    seed = (seed * 7919 + 17) % 9973;
    out.push(1 + (seed % 3));
  }
  return out;
}

export function ReceiptPrinter({
  title,
  subtitle,
  blocks,
  footer,
  barcode,
  width = 300,
  printSeconds = 2.4,
  lightColor = "#22c55e",
  tearable = true,
  onTear,
  className = "",
  style,
}: ReceiptPrinterProps) {
  const paperRef = useRef<HTMLDivElement>(null);
  const [printed, setPrinted] = useState(false);
  const [torn, setTorn] = useState(false);
  const [drag, setDrag] = useState(0);
  const startY = useRef<number | null>(null);
  const reduced =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (reduced) { setPrinted(true); return; }
    const t = setTimeout(() => setPrinted(true), printSeconds * 1000 + 150);
    return () => clearTimeout(t);
  }, [printSeconds, reduced]);

  function tear() {
    if (torn || !tearable) return;
    setTorn(true);
    onTear?.();
  }

  function onDown(e: React.PointerEvent) {
    if (!printed || torn || !tearable) return;
    startY.current = e.clientY;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function onMove(e: React.PointerEvent) {
    if (startY.current == null) return;
    setDrag(Math.max(0, startY.current - e.clientY));
  }
  function onUp() {
    if (startY.current == null) return;
    startY.current = null;
    if (drag > 70) tear();
    setDrag(0);
  }

  const paperStyle: CSSProperties = torn
    ? { transform: "translateY(-140%) rotate(-6deg)", opacity: 0, transition: "transform .7s cubic-bezier(.22,1,.36,1), opacity .7s" }
    : drag
      ? { transform: `translateY(${-drag}px) rotate(${-drag / 40}deg)`, transition: "none" }
      : {};

  return (
    <div className={`ck-receipt ${className}`} style={{ ...style, ["--rw" as string]: `${width}px`, ["--rp" as string]: `${printSeconds}s` }}>
      <style>{CSS}</style>
      <div className="ck-receipt__stage">
        <div
          ref={paperRef}
          className={`ck-receipt__paper ${reduced || printed ? "is-static" : ""} ${tearable && printed && !torn ? "is-tearable" : ""}`}
          style={paperStyle}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          role="document"
          aria-label={`${title} receipt`}
        >
          <div className="ck-receipt__edge" aria-hidden />
          <p className="ck-receipt__title">{title}</p>
          {subtitle && <p className="ck-receipt__sub">{subtitle}</p>}
          {blocks.map((b, i) =>
            b.kind === "rule" ? (
              <hr key={i} className="ck-receipt__rule" />
            ) : b.kind === "text" ? (
              <p key={i} className={`ck-receipt__text ${b.center ? "c" : ""} ${b.strong ? "s" : ""}`}>{b.text}</p>
            ) : (
              <dl key={i} className="ck-receipt__rows">
                {b.rows.map((r, k) => (
                  <div key={k} className={`${r.strong ? "s" : ""} ${r.muted ? "m" : ""}`}>
                    <dt>{r.label}</dt>
                    {r.value != null && <dd>{r.value}</dd>}
                  </div>
                ))}
              </dl>
            ),
          )}
          {barcode && (
            <div className="ck-receipt__bar" aria-label={`Barcode ${barcode}`}>
              <div className="ck-receipt__lines" aria-hidden>
                {bars(barcode).map((w, i) => (
                  <i key={i} style={{ width: w, background: i % 2 ? "transparent" : undefined }} />
                ))}
              </div>
              <span>{barcode}</span>
            </div>
          )}
          {footer && <p className="ck-receipt__foot">{footer}</p>}
        </div>
      </div>
      <div className="ck-receipt__printer" aria-hidden>
        <span className="ck-receipt__slot" />
        <span className="ck-receipt__light" style={{ background: lightColor, boxShadow: `0 0 8px ${lightColor}` }} />
      </div>
      {tearable && printed && !torn && (
        <button type="button" className="ck-receipt__tear" onClick={tear}>
          Tear off ↑ <span>or drag the paper up</span>
        </button>
      )}
    </div>
  );
}

const CSS = `
.ck-receipt{position:relative;width:calc(var(--rw) + 56px);margin-inline:auto;user-select:none}
.ck-receipt__stage{position:relative;overflow:hidden;padding-top:24px;margin:0 28px;display:flex;justify-content:center}
.ck-receipt__paper{position:relative;width:var(--rw);background:#f1efe9;color:#25252a;padding:26px 22px 20px;
  font-family:ui-monospace,"SFMono-Regular","Geist Mono",Menlo,Consolas,monospace;font-size:13.5px;line-height:1.5;
  box-shadow:0 12px 30px -18px rgba(0,0,0,.45);transform-origin:50% 100%;
  animation:ck-receipt-print var(--rp) steps(14,end) both}
.ck-receipt__paper.is-static{animation:none}
.ck-receipt__paper.is-tearable{cursor:grab;touch-action:none}
.ck-receipt__paper.is-tearable:active{cursor:grabbing}
@keyframes ck-receipt-print{from{transform:translateY(100%)}to{transform:translateY(0)}}
.ck-receipt__edge{position:absolute;left:0;right:0;top:-8px;height:9px;
  background:linear-gradient(-45deg,#f1efe9 5px,transparent 0) 0 0/10px 10px,linear-gradient(45deg,#f1efe9 5px,transparent 0) 0 0/10px 10px}
.ck-receipt__title{text-align:center;font-weight:700;letter-spacing:.22em;font-size:15px;text-transform:uppercase}
.ck-receipt__sub{text-align:center;color:#6b6b72;font-size:12.5px;margin-top:2px}
.ck-receipt__rule{border:0;border-top:1.5px dashed #b9b7b0;margin:12px 0}
.ck-receipt__rows{display:grid;gap:3px;margin:12px 0}
.ck-receipt__rows div{display:flex;justify-content:space-between;gap:12px}
.ck-receipt__rows dt{min-width:0;overflow-wrap:anywhere}
.ck-receipt__rows dd{text-align:right;white-space:nowrap}
.ck-receipt__rows .m{color:#77767c}
.ck-receipt__rows .s{font-weight:700;font-size:15px}
.ck-receipt__text{margin:8px 0;font-size:12.5px;color:#4a4a50}
.ck-receipt__text.c{text-align:center}.ck-receipt__text.s{font-weight:700;color:#25252a}
.ck-receipt__bar{margin-top:14px;text-align:center}
.ck-receipt__lines{display:flex;justify-content:center;height:42px;gap:1px}
.ck-receipt__lines i{display:block;height:100%;background:#25252a}
.ck-receipt__bar span{display:block;font-size:11.5px;letter-spacing:.3em;margin-top:4px}
.ck-receipt__foot{text-align:center;margin-top:12px;font-size:13px}
.ck-receipt__printer{position:relative;height:56px;margin-top:-6px;border-radius:12px;
  background:linear-gradient(180deg,#2c2c30,#18181b);box-shadow:0 18px 30px -16px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.08)}
.ck-receipt__slot{position:absolute;left:22px;right:22px;top:6px;height:5px;border-radius:3px;background:#050506}
.ck-receipt__light{position:absolute;right:20px;bottom:18px;width:7px;height:7px;border-radius:50%}
.ck-receipt__tear{display:block;margin:14px auto 0;font:600 14px/1 inherit;color:inherit;background:none;border:0;cursor:pointer;text-align:center}
.ck-receipt__tear span{display:block;font-weight:400;font-size:12px;opacity:.6;margin-top:4px}
`;
