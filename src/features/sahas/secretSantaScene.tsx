/** Decoration for the Secret Santa page. All of it is hidden from screen readers and moves by CSS only. */

const BULBS = ["#ff5a52", "#e9c46a", "#6fd3a0", "#7cc4ff"];
/** [left %, top %, size px] */
const STARS = [[11, 24, 13], [15, 68, 9], [29, 18, 9], [50, 14, 14], [53, 70, 8], [68, 19, 10], [86, 30, 12], [89, 72, 9]];
const SPARK = "M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z";
/** [left %, delay s, colour] */
const PARCELS = [[13, 0, "#d6373c"], [49.5, 5, "#3b7dd8"], [87, 9, "#e9a93a"]] as const;
function Gift({ x, y, w, h, box, ribbon, className }: { x: number; y: number; w: number; h: number; box: string; ribbon: string; className?: string }) {
  const mid = x + w / 2;
  return (
    <g className={className}>
      <rect x={x} y={y} width={w} height={h} rx="3" fill={box} />
      <rect x={x - 3} y={y - 7} width={w + 6} height="10" rx="3" fill={box} />
      <rect x={x - 3} y={y + 2} width={w + 6} height="2.5" fill="#000" opacity="0.18" />
      <rect x={mid - 4} y={y - 7} width="8" height={h + 7} fill={ribbon} />
      <path d={`M${mid} ${y - 7}c-14 -16 -26 -2 -4 2zM${mid} ${y - 7}c14 -16 26 -2 4 2z`} fill={ribbon} />
    </g>
  );
}

function Reindeer({ x, lead }: { x: number; lead?: boolean }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d="M8 56l-8 22M18 58l2 22M42 56l10 20M34 58l-4 22" stroke="#9a6334" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="25" cy="50" rx="24" ry="12" fill="#b3763f" />
      <path d="M40 46l12-22" stroke="#b3763f" strokeWidth="11" strokeLinecap="round" />
      <ellipse cx="56" cy="23" rx="11" ry="8" fill="#b3763f" />
      <path d="M52 16l-6-14M49 9l-8-3M57 15l5-13M60 8l8-2" stroke="#e8cfa6" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="57" cy="21" r="1.8" fill="#1f140d" />
      <circle cx="66" cy="25" r="3.5" fill={lead ? "#ff3b30" : "#4a2c17"} />
    </g>
  );
}

function Sleigh() {
  return (
    <svg viewBox="0 0 330 90" aria-hidden="true" focusable="false">
      <path d="M100 52Q180 66 270 40" fill="none" stroke="#e9c46a" strokeWidth="2" />
      <path d="M26 34C8 30 6 8 30 8c18 0 24 14 18 28z" fill="#a9763f" />
      <circle cx="68" cy="26" r="11" fill="#f4c7a1" />
      <path d="M58 28q0 22 11 22t11-22q-11 8-22 0z" fill="#fffaf0" />
      <path d="M56 20q6-22 28-10l8 12-14-4z" fill="#c92a2f" />
      <rect x="55" y="16" width="26" height="6" rx="3" fill="#fffaf0" />
      <circle cx="92" cy="23" r="4" fill="#fffaf0" />
      <path d="M10 34h72q4 16 26 8q-2 28-30 28H34Q12 66 10 34z" fill="#c92a2f" />
      <path d="M12 46h74" stroke="#e9c46a" strokeWidth="4" />
      <path d="M34 70v10M78 70v10M10 80h92q16 0 14-14" fill="none" stroke="#e9c46a" strokeWidth="4" strokeLinecap="round" />
      <Reindeer x={140} />
      <Reindeer x={230} lead />
    </svg>
  );
}

/** A hanging lantern with a flickering candle. */
function Lantern() {
  return (
    <svg viewBox="0 0 60 96">
      <circle className="ck-santa-halo" cx="30" cy="52" r="46" fill="url(#ck-santa-warm)" />
      <circle cx="30" cy="7" r="6" fill="none" stroke="#e9c46a" strokeWidth="2.5" />
      <path d="M11 28Q30 6 49 28Z" fill="#c9992f" />
      <rect x="8" y="26" width="44" height="7" rx="2" fill="#e9c46a" />
      <path d="M13 33h34l-4 44H17z" fill="url(#ck-santa-glass)" />
      <path className="ck-santa-flame" d="M30 44c8 9 7 18 0 18s-8-9 0-18z" fill="#fff6cf" />
      <rect x="27" y="62" width="6" height="14" rx="1" fill="#c92a2f" />
      <path d="M13 33l4 44M47 33l-4 44M30 33v9M13 33h34" fill="none" stroke="#a97c22" strokeWidth="2.5" />
      <rect x="13" y="76" width="34" height="7" rx="2" fill="#e9c46a" />
      <path d="M22 83h16l-8 11z" fill="#c9992f" />
    </svg>
  );
}

function Bauble({ colour }: { colour: string }) {
  return (
    <svg viewBox="0 0 40 48">
      <rect x="15" y="0" width="10" height="9" rx="2" fill="#e9c46a" />
      <circle cx="20" cy="27" r="19" fill={colour} />
      <path d="M2 23q18 9 36 0M3 33q17 9 34 0" fill="none" stroke="#ffe29a" strokeWidth="2" opacity="0.75" />
      <ellipse cx="13" cy="18" rx="4" ry="6" fill="#fff" opacity="0.45" transform="rotate(35 13 18)" />
    </svg>
  );
}

function HangingStar() {
  return (
    <svg viewBox="0 0 24 24">
      <path d="M12 1l3 7.2 7.8.6-6 5 1.9 7.6L12 17.3l-6.7 4.1 1.9-7.6-6-5 7.8-.6z" fill="#ffd45e" />
    </svg>
  );
}

type Hang = { kind: "lantern" | "star" | "red" | "gold"; side: "left" | "right"; at: string; drop: number; size: number; show?: "wide" | "narrow" };
const HANGING: Hang[] = [
  // wide screens: clusters in the side margins
  { kind: "lantern", side: "left", at: "1.2%", drop: 120, size: 58, show: "wide" },
  { kind: "red", side: "left", at: "5.6%", drop: 56, size: 30, show: "wide" },
  { kind: "star", side: "left", at: "8.4%", drop: 210, size: 22, show: "wide" },
  { kind: "lantern", side: "left", at: "4%", drop: 290, size: 40, show: "wide" },
  { kind: "lantern", side: "right", at: "1.4%", drop: 220, size: 54, show: "wide" },
  { kind: "gold", side: "right", at: "5.8%", drop: 100, size: 32, show: "wide" },
  { kind: "lantern", side: "right", at: "7%", drop: 30, size: 40, show: "wide" },
  { kind: "star", side: "right", at: "3.6%", drop: 380, size: 20, show: "wide" },
  // smaller screens: only the top corners
  { kind: "lantern", side: "left", at: "1%", drop: 8, size: 30, show: "narrow" },
  { kind: "lantern", side: "right", at: "1%", drop: 20, size: 30, show: "narrow" },
];

/** Behind the words: the night sky with its snow, garland, lanterns, stars, sleigh and snowy ground. */
export function SantaSky() {
  return (
    <div className="ck-santa-sky" aria-hidden="true">
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <defs>
          <radialGradient id="ck-santa-warm"><stop offset="0" stopColor="#ffcf66" stopOpacity="0.55" /><stop offset="1" stopColor="#ffcf66" stopOpacity="0" /></radialGradient>
          <linearGradient id="ck-santa-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffdf8a" stopOpacity="0.75" /><stop offset="1" stopColor="#f08a24" stopOpacity="0.85" /></linearGradient>
        </defs>
      </svg>
      <div className="ck-santa-snow" />
      {STARS.map(([left, top, size], i) => (
        <svg key={i} className="ck-santa-star" viewBox="0 0 24 24" width={size} height={size} style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${(i % 5) * 0.6}s` }}>
          <path d={SPARK} fill="#ffe9a3" />
        </svg>
      ))}
      <div className="ck-santa-flight"><Sleigh /></div>
      {PARCELS.map(([left, delay, colour]) => (
        <svg key={left} className="ck-santa-parcel" viewBox="0 0 40 40" width="24" height="24" style={{ left: `${left}%`, animationDelay: `${delay}s` }}>
          <Gift x={6} y={12} w={28} h={24} box={colour as string} ribbon="#fffaf0" />
        </svg>
      ))}
      <div className="ck-santa-garland" />
      {HANGING.map((h, i) => (
        <div key={i} className={`ck-santa-hang ck-santa-${h.show}`}
          style={{ [h.side]: h.at, "--drop": `${h.drop}px`, "--size": `${h.size}px`, animationDelay: `${-i * 0.9}s` } as React.CSSProperties}>
          <i />
          {h.kind === "lantern" ? <Lantern /> : h.kind === "star" ? <HangingStar /> : <Bauble colour={h.kind === "red" ? "#c92a2f" : "#d9a93f"} />}
        </div>
      ))}
      <svg className="ck-santa-ground" viewBox="0 0 1440 76" preserveAspectRatio="none">
        <path d="M0 34C180 2 330 52 540 36S900 4 1100 30S1330 48 1440 20V76H0Z" fill="#cfe3dc" />
        <path d="M0 52C200 26 380 66 620 52S1000 30 1180 50S1360 58 1440 44V76H0Z" fill="var(--santa-page)" />
      </svg>
      <Pines side="left" />
      <Pines side="right" />
    </div>
  );
}

function Pines({ side }: { side: "left" | "right" }) {
  return (
    <svg className={`ck-santa-pines ck-santa-pines-${side}`} viewBox="0 0 130 110">
      {[[34, 8, 1], [82, 40, 0.68], [110, 58, 0.5]].map(([x, y, k]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${k})`}>
          <path d="M0 0L22 34H11L32 64H18L40 98H-40L-18 64H-32L-11 34H-22Z" fill="#1f6b49" />
          <path d="M0 0L13 20Q0 28-13 20Z" fill="#eef5f1" />
          <rect x="-5" y="96" width="10" height="14" fill="#5f3a1c" />
        </g>
      ))}
    </svg>
  );
}
