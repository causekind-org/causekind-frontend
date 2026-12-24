import type { CSSProperties } from "react";
import { LandingText } from "@/components/LandingTranslation";
import { isChristmasThemeActive } from "@/lib/christmas";

/**
 * Christmas decorations for the guest home page (2026). Every piece renders nothing outside the
 * Christmas window (lib/christmas.ts), and christmasHome.css hides them for signed-in visitors.
 * The garland is Atharva's Secret Santa garland (public/images/christmas).
 * All of it is decoration: hidden from screen readers, no words of its own except the two
 * parcel labels on the hero.
 */

const on = () => isChristmasThemeActive();

/** Pine garland with glowing bulbs, along the top edge of a dark panel. */
export function XmasGarland({ className = "" }: { className?: string }) {
  if (!on()) return null;
  return <span aria-hidden="true" className={`ck-xd ck-xd-garland ${className}`} />;
}

/** A ribbon bow. `colour` is the ribbon, `shade` its darker fold. */
export function XmasBow({ colour = "#c92a2f", shade = "#8f1418", className = "", style }: { colour?: string; shade?: string; className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 100 62" aria-hidden="true" focusable="false">
      <path d="M46 31L33 57l7-3 4 7 8-27zM54 31l13 26-7-3-4 7-8-27z" fill={shade} />
      <path d="M50 28C38 9 14 3 9 18c-4 13 17 19 41 12z" fill={colour} />
      <path d="M50 28C62 9 86 3 91 18c4 13-17 19-41 12z" fill={colour} />
      <path d="M50 29C41 19 26 15 20 21c9 2 19 5 30 9zM50 29c9-10 24-14 30-8-9 2-19 5-30 9z" fill={shade} opacity=".55" />
      <path d="M17 15q7-6 16-3M83 15q-7-6-16-3" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".35" />
      <rect x="42" y="21" width="16" height="15" rx="6" fill={shade} />
      <rect x="45" y="23" width="7" height="4" rx="2" fill="#fff" opacity=".25" />
    </svg>
  );
}

/** The lid of a wrapped present, with its bow, on top of a "What we do" card (desktop). */
export function XmasLid({ lid, bow, bowShade }: { lid: string; bow: string; bowShade: string }) {
  if (!on()) return null;
  return (
    // data-xsnow="live": snow settles on it, and it moves (it opens on hover), so XmasSnowfall reads its tilt every frame
    <span aria-hidden="true" data-xsnow="live" className="ck-xd ck-xd-lid" style={{ "--lid": lid } as CSSProperties}>
      <XmasBow colour={bow} shade={bowShade} />
    </span>
  );
}

/** A bow tied over the top edge of a card (NGO drives). */
export function XmasCardBow() {
  if (!on()) return null;
  return (
    <span aria-hidden="true" className="ck-xd ck-xd-cardbow">
      <XmasBow colour="#c92a2f" shade="#8f1418" />
    </span>
  );
}

/** Striped shop awning with a scalloped edge, over the donate card (after Atharva's gift shop). */
export function XmasAwning() {
  if (!on()) return null;
  // data-xsnow: snow settles on top (XmasSnowfall); "plain" because its mask scallops the bottom edge, not the top
  return <span aria-hidden="true" data-xsnow="plain" className="ck-xd ck-xd-awning" />;
}

/** A Santa hat, perched on the corner of the phone in "How it works". */
export function XmasSantaHat() {
  if (!on()) return null;
  return (
    <span aria-hidden="true" className="ck-xd ck-xd-hat">
      <svg viewBox="0 0 120 96" focusable="false">
        <path d="M12 74C18 40 44 14 78 12c18-1 28 10 26 22-12-4-22 6-22 40z" fill="#c92a2f" />
        <path d="M60 74c2-28 16-46 38-46-8 6-16 18-16 46z" fill="#a4161a" />
        <circle cx="104" cy="36" r="11" fill="#fffaf0" />
        <circle cx="101" cy="33" r="4" fill="#fff" />
        <rect x="4" y="66" width="88" height="22" rx="11" fill="#fffaf0" />
        <path d="M10 82q40 6 78 0" fill="none" stroke="#e6dccb" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/** The green gift tag on the hero picture (desktop). `tagFont` is the hero's handwriting class. */
export function XmasGiftTag({ tagFont = "" }: { tagFont?: string }) {
  if (!on()) return null;
  return (
    <span aria-hidden="true" className={`ck-xd ck-xd-tag ${tagFont}`}>
      <LandingText>Open with kindness</LandingText>
    </span>
  );
}

/** A pine wreath with a big red velvet bow, hung on the corner of the founder's photo. */
export function XmasWreath() {
  if (!on()) return null;
  return <span aria-hidden="true" className="ck-xd ck-xd-wreath" />;
}

/** A decorated tree with presents, beside the review score. */
export function XmasTree() {
  if (!on()) return null;
  return <span aria-hidden="true" className="ck-xd ck-xd-tree" />;
}

/**
 * Santa with his sack, waving, beside "Meet our team". Drawn inline (not an image) so the
 * waving hand can move; flat colours only, so the copies in the page's desktop and phone
 * trees never share an id.
 */
export function XmasSanta({ className = "" }: { className?: string }) {
  if (!on()) return null;
  return (
    <svg className={`ck-xd ck-xd-santa ${className}`} viewBox="0 0 220 270" aria-hidden="true" focusable="false">
      <ellipse cx="104" cy="258" rx="66" ry="8" fill="#5b3218" opacity=".16" />
      <path d="M14 196Q8 150 40 140Q34 128 46 124Q58 128 52 140Q84 152 76 200Q72 236 44 236Q18 234 14 196Z" fill="#9a6334" />
      <path d="M40 140Q46 146 52 140" stroke="#6b3f1e" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M24 190Q30 170 44 162" stroke="#b98250" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".7" />
      <path d="M70 222h30v20q0 8-8 8H60q-8 0-8-6t10-8h8z" fill="#2b1d17" />
      <path d="M112 222h30v14h8q10 2 10 8t-8 6h-32q-8 0-8-8z" fill="#2b1d17" />
      <rect x="72" y="200" width="28" height="26" fill="#a3161b" />
      <rect x="112" y="200" width="28" height="26" fill="#a3161b" />
      <rect x="68" y="218" width="36" height="8" rx="4" fill="#fffaf0" />
      <rect x="108" y="218" width="36" height="8" rx="4" fill="#fffaf0" />
      <path d="M62 132Q106 112 150 132Q166 170 162 206Q106 222 50 206Q46 170 62 132Z" fill="#c92a2f" />
      <path d="M106 124Q132 126 150 132Q166 170 162 206Q134 214 106 214Z" fill="#a3161b" opacity=".45" />
      <path d="M50 200Q106 216 162 200L164 212Q106 230 48 212Z" fill="#fffaf0" />
      <rect x="100" y="128" width="12" height="80" fill="#fffaf0" />
      <rect x="54" y="166" width="104" height="14" rx="3" fill="#2b1d17" />
      <rect x="94" y="163" width="24" height="20" rx="3" fill="none" stroke="#e9c46a" strokeWidth="4" />
      <path d="M64 136Q46 150 48 176" stroke="#c92a2f" strokeWidth="22" strokeLinecap="round" fill="none" />
      <rect x="36" y="168" width="24" height="9" rx="4.5" fill="#fffaf0" />
      <ellipse cx="49" cy="186" rx="12" ry="11" fill="#2f6b44" />
      <g className="ck-xd-santa-wave">
        <path d="M148 138Q172 124 180 96" stroke="#b81f24" strokeWidth="22" strokeLinecap="round" fill="none" />
        <rect x="168" y="92" width="26" height="9" rx="4.5" fill="#fffaf0" transform="rotate(-20 181 96)" />
        <path d="M174 86Q168 68 178 66Q184 66 184 76Q186 62 194 64Q200 66 196 80Q204 74 206 80Q206 88 196 92Q184 98 174 86Z" fill="#2f6b44" />
      </g>
      <circle cx="106" cy="86" r="34" fill="#f6caa6" />
      <path d="M70 86Q68 132 106 140Q144 132 142 86Q134 104 122 104Q106 112 90 104Q78 104 70 86Z" fill="#fffaf0" stroke="#e6dccb" strokeWidth="2" />
      <path d="M80 118Q92 130 106 132Q120 130 132 118" stroke="#e4ddd0" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <circle cx="84" cy="92" r="7" fill="#f2998f" opacity=".55" />
      <circle cx="128" cy="92" r="7" fill="#f2998f" opacity=".55" />
      <path d="M90 80q5-5 10 0M112 80q5-5 10 0" stroke="#3a2418" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M106 96q-16 2-22 10q12 4 22-4q10 8 22 4q-6-8-22-10z" fill="#fffaf0" stroke="#e6dccb" strokeWidth="1.6" />
      <circle cx="106" cy="94" r="6" fill="#e8907e" />
      <path d="M100 108q6 4 12 0" stroke="#a3161b" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M72 64Q78 22 116 24Q146 28 160 58Q162 66 154 70Q146 46 128 42Q140 56 140 64Z" fill="#c92a2f" />
      <circle cx="158" cy="72" r="10" fill="#fffaf0" />
      <rect x="66" y="56" width="80" height="16" rx="8" fill="#fffaf0" stroke="#e6dccb" strokeWidth="1.5" />
    </svg>
  );
}

/** "To: someone near you", written on the parcel label above the hero heading. */
export function XmasToLine({ font = "" }: { font?: string }) {
  if (!on()) return null;
  return (
    <span aria-hidden="true" className={`ck-xd ck-xd-to ${font}`}>
      <LandingText>To: someone near you</LandingText>
    </span>
  );
}

/** Slowly falling snow over a section. Still for reduced motion. */
export function XmasSnow({ className = "" }: { className?: string }) {
  if (!on()) return null;
  return <span aria-hidden="true" className={`ck-xd ck-xd-snow ${className}`} />;
}
