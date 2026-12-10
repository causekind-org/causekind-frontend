"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, ClipboardList, Home, LayoutDashboard, Menu, User } from "lucide-react";
import { LandingText } from "@/components/LandingTranslation";

/**
 * New guest home, phase 2 (2026-12-08): "One gift, five steps". Steps on the
 * left; on desktop a sticky phone shows the matching app screen as each step
 * reaches the middle of the screen. On a phone each step carries its own small
 * screen under the text. The phone uses the real CauseKind mobile chrome
 * (MobileUI.tsx: top bar, glass dock Home / In-Kind Requests / Dashboard /
 * Profile) and role colours (donee navy, donor orange, checks in NGO green).
 * Replaces HowItWorksDesktop / HowItWorksSection and the TrustSafetySection
 * on the new guest home. Design source: _design-drafts/home-focused.
 */

const DONOR = { a: "#b04a15", soft: "#fbeadf" };
const DONEE = { a: "#1e3a60", soft: "#e4ecf6" };
const NGO = "#1E6B4F";

type Role = typeof DONOR;
type Dock = "home" | "req" | "dash" | "prof";

const STEPS: { n: string; title: string; body: string; who: string; whoTone: "donee" | "team" | "donor" | "both" }[] = [
  { n: "01", title: "A need is posted", body: "Ravi in Nashik needs a laptop for his classes. He fills a three-step form once, and his details are saved for next time.", who: "Person in need", whoTone: "donee" },
  { n: "02", title: "We check the person", body: "AI screens the request, then a person on our team checks the ID and household details. Bigger needs get more checks.", who: "CauseKind team", whoTone: "team" },
  { n: "03", title: "A donor offers the item", body: "Meera, 3 km away, has a laptop she doesn't use. She offers it, and they plan the hand-over in chat, without sharing phone numbers.", who: "Donor", whoTone: "donor" },
  { n: "04", title: "Hand-over with a code", body: "They meet. Ravi reads out a 4-digit code from his app and Meera types it in. That proves the item reached the right person.", who: "Donor and person in need", whoTone: "both" },
  { n: "05", title: "A certificate arrives", body: "Meera gets a certificate with a QR code. Anyone can scan it to check the gift is real.", who: "Donor", whoTone: "donor" },
];

const WHO_STYLE: Record<string, string> = {
  donee: "bg-[#1b2a40] text-[#a9c6ec]", team: "bg-[#16302a] text-[#a8dcc4]", donor: "bg-[#3a2416] text-[#f0b97a]", both: "bg-[#262626] text-stone-300",
};

function Screen({ role, dock, children }: { role: Role; dock: Dock; children: ReactNode }) {
  const items: { k: Dock; icon: typeof Home; label: string }[] = [
    { k: "home", icon: Home, label: "Home" }, { k: "req", icon: ClipboardList, label: "In-Kind Requests" },
    { k: "dash", icon: LayoutDashboard, label: "Dashboard" }, { k: "prof", icon: User, label: "Profile" },
  ];
  return (
    <div className="flex h-full flex-col bg-[#faf8f5] text-[#1c1410]">
      <div className="flex h-10 items-center justify-between px-6 pt-3 text-xs font-semibold"><span>9:41</span><span className="tracking-widest">▂▄▆ ▮</span></div>
      <div className="flex items-center justify-between border-b border-[#eee6dc] px-4 pb-2.5 pt-2">
        <span className="flex items-center gap-2 text-[15px] font-bold"><i className="size-5 rounded-md" style={{ background: role.a }} />CauseKind</span>
        <span className="flex gap-2">
          <span className="grid size-[30px] place-items-center rounded-[10px] border border-[#eee6dc] bg-white"><Bell className="size-3.5" /></span>
          <span className="grid size-[30px] place-items-center rounded-[10px] border border-[#eee6dc] bg-white"><Menu className="size-3.5" /></span>
        </span>
      </div>
      <div className="flex flex-1 flex-col overflow-hidden px-4 pt-3.5">{children}</div>
      <div className="mx-2.5 mb-3 grid h-[58px] grid-cols-4 items-center rounded-[22px] border border-[#eee6dc] bg-white/75 px-1.5 shadow-[0_10px_24px_-14px_rgba(60,30,10,.35)] backdrop-blur">
        {items.map(({ k, icon: Icon, label }) => {
          const on = k === dock;
          return (
            <span key={k} className="relative grid h-[46px] place-items-center rounded-2xl" style={on ? { background: role.soft, color: role.a } : { color: "#8a7d72" }}>
              <Icon className={`size-[19px] ${on ? "-translate-y-1.5" : ""}`} aria-hidden />
              {on && <em className="absolute inset-x-0.5 bottom-1 truncate text-center text-[8.5px] font-extrabold not-italic">{label}</em>}
            </span>
          );
        })}
      </div>
    </div>
  );
}

const box = "mt-2 rounded-[14px] border border-[#eee6dc] bg-white px-3 py-2.5 text-[12.5px] leading-snug";
const lbl = "block text-[10.5px] font-semibold text-[#8a7d72]";
const cta = (c: string) => ({ background: c });

function ScreenFor({ i, codeFilled }: { i: number; codeFilled: number }) {
  if (i === 0) return (
    <Screen role={DONEE} dock="req">
      <span className="text-[11px] font-medium text-[#8a7d72]">Post a need · step 3 of 3</span>
      <h5 className="m-0 mt-0.5 text-[19px] font-bold tracking-tight">Check and submit</h5>
      <div className="mt-2.5 flex gap-1">{[0, 1, 2].map((k) => <span key={k} className="h-1 flex-1 rounded" style={{ background: DONEE.a }} />)}</div>
      <div className={box}><span className={lbl}>Item</span><b className="text-sm">Laptop</b><span className="block text-[11.5px] text-[#8a7d72]">Education · Qty 1</span></div>
      <div className={box}><span className={lbl}>Why it helps</span>For my online classes. I study on my phone right now.</div>
      <div className={box}><span className={lbl}>Pickup area</span>Nashik Road, Nashik</div>
      <div className="mb-2.5 mt-auto grid h-11 place-items-center rounded-xl text-sm font-semibold text-white" style={cta(DONEE.a)}>Submit need</div>
    </Screen>
  );
  if (i === 1) return (
    <Screen role={DONEE} dock="dash">
      <span className="text-[11px] font-medium text-[#8a7d72]">My requests</span>
      <h5 className="m-0 mt-0.5 text-[19px] font-bold tracking-tight">Laptop for classes</h5>
      <span className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-lg bg-[#e2f1ea] px-2.5 py-1.5 text-xs font-semibold" style={{ color: NGO }}><i className="size-1.5 rounded-full" style={{ background: NGO }} />Approved · visible to donors</span>
      <ul className={`${box} list-none`}>
        {["ID document matches", "AI screening passed", "Household details checked", "Reviewed by CauseKind team"].map((t) => (
          <li key={t} className="flex items-center gap-2 border-b border-dashed border-[#eee6dc] py-1.5 text-xs last:border-0">
            <i className="grid size-[18px] place-items-center rounded-md text-[11px] not-italic text-white" style={{ background: NGO }}>✓</i>{t}
          </li>
        ))}
      </ul>
      <div className="mt-2 rounded-[14px] px-3 py-2.5 text-[12.5px]" style={{ background: DONEE.soft, color: DONEE.a }}>Donors near Nashik can now offer this item.</div>
    </Screen>
  );
  if (i === 2) return (
    <Screen role={DONOR} dock="dash">
      <span className="text-[11px] font-medium text-[#8a7d72]">Chat · Laptop for Ravi</span>
      <h5 className="m-0 mt-0.5 text-[19px] font-bold tracking-tight">Ravi K. <span className="rounded-md bg-[#e2f1ea] px-1.5 py-0.5 align-middle text-[11px]" style={{ color: NGO }}>✓ checked</span></h5>
      {[["me", "Hi Ravi, I have a working laptop with its charger."], ["them", "Thank you so much! Can we meet near the college gate?"], ["me", "Saturday at 11 works."], ["them", "See you then 🙏"]].map(([w, t], k) => (
        <div key={k} className={`mt-2 max-w-[82%] rounded-[14px] px-3 py-2 text-[12.5px] leading-snug ${w === "me" ? "ml-auto rounded-br text-white" : "rounded-bl border border-[#eee6dc] bg-white"}`} style={w === "me" ? { background: DONOR.a } : undefined}>{t}</div>
      ))}
      <p className="mb-2.5 mt-auto text-center text-[11.5px] text-[#8a7d72]">🔒 Phone numbers stay hidden</p>
    </Screen>
  );
  if (i === 3) return (
    <Screen role={DONOR} dock="dash">
      <span className="text-[11px] font-medium text-[#8a7d72]">Hand-over · Laptop for Ravi</span>
      <h5 className="m-0 mt-0.5 text-[19px] font-bold tracking-tight">Enter Ravi&apos;s code</h5>
      <div className="mb-3 mt-6 flex justify-center gap-2">
        {"4826".split("").map((d, k) => (
          <span key={k} className="grid h-14 w-[46px] place-items-center rounded-[14px] border-2 bg-white font-mono text-[23px] font-semibold transition"
            style={{ borderColor: k < codeFilled ? DONOR.a : "#eee6dc" }}>{k < codeFilled ? d : ""}</span>
        ))}
      </div>
      <p className="text-center text-xs text-[#5b4f45]">Ask Ravi for the 4-digit code in his app</p>
      <div className="mb-2.5 mt-auto grid h-11 place-items-center rounded-xl text-sm font-semibold text-white" style={cta(DONOR.a)}>
        {codeFilled >= 4 ? "✓ Hand-over confirmed" : "Confirm hand-over"}
      </div>
    </Screen>
  );
  return (
    <Screen role={DONOR} dock="prof">
      <span className="text-[11px] font-medium text-[#8a7d72]">Certificates</span>
      <h5 className="m-0 mt-0.5 text-[19px] font-bold tracking-tight">Thank you, Meera</h5>
      <div className="mt-2.5 rounded-2xl border border-[#e3d9bf] bg-gradient-to-br from-[#fffaf0] to-white p-3.5 text-center">
        <small className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9a7b3c]">Certificate of giving</small>
        <h6 className="m-0 mt-1 font-serif text-2xl font-medium">Meera S.</h6>
        <p className="m-0 text-xs text-[#5b4f45]">gave a laptop to Ravi K. in Nashik<br />on 7 December 2026</p>
        <svg viewBox="0 0 12 12" className="mx-auto mt-3 size-16" aria-hidden>
          {Array.from({ length: 144 }, (_, k) => {
            const x = k % 12, y = Math.floor(k / 12);
            const corner = (x < 3 && y < 3) || (x > 8 && y < 3) || (x < 3 && y > 8);
            return corner || (x * 7 + y * 13 + x * y) % 3 === 0 ? <rect key={k} x={x} y={y} width=".92" height=".92" fill="#111614" /> : null;
          })}
        </svg>
      </div>
      <div className="mb-2.5 mt-auto grid h-11 place-items-center rounded-xl text-sm font-semibold text-white" style={cta(DONOR.a)}>Share certificate</div>
    </Screen>
  );
}

export function NewHomeHowItWorks() {
  const [active, setActive] = useState(0);
  const [code, setCode] = useState(4);
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i)); }),
      { rootMargin: "-45% 0px -45% 0px" },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  // The code types itself in when the hand-over step is reached.
  useEffect(() => {
    if (active !== 3) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setCode(4); return; }
    setCode(0);
    const ids = [1, 2, 3, 4].map((k) => setTimeout(() => setCode(k), 300 + k * 330));
    return () => ids.forEach(clearTimeout);
  }, [active]);

  return (
    <section id="how-it-works" aria-labelledby="new-how-h" className="scroll-mt-24 bg-[#111614] py-20 text-[#eef1ee] lg:py-28">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
        <span className="text-[13px] font-semibold text-[var(--ck-role-highlight)]"><LandingText>How it works</LandingText></span>
        <h2 id="new-how-h" className="m-0 mt-3 text-4xl font-extrabold leading-none tracking-tight sm:text-6xl">
          <LandingText>One gift,</LandingText> <span className="font-serif font-medium italic text-[var(--ck-role-highlight)]"><LandingText>five steps,</LandingText></span> <LandingText>fully tracked.</LandingText>
        </h2>
        <p className="mt-4 max-w-xl text-lg text-[#a9b3ae]"><LandingText>This is exactly what happens inside the app. Scroll, and the phone shows each step.</LandingText></p>

        <div className="mt-14 grid gap-14 lg:grid-cols-2">
          <div>
            {STEPS.map((s, i) => (
              <div key={s.n} ref={(el) => { refs.current[i] = el; }} data-i={i}
                className={`border-t border-[#26302c] py-9 transition-opacity duration-500 ${active === i ? "opacity-100" : "lg:opacity-35"}`}>
                <span className="font-mono text-[13px] text-[var(--ck-role-highlight)]">{s.n}</span>
                <h3 className="m-0 mt-2 text-[28px] font-bold tracking-tight"><LandingText>{s.title}</LandingText></h3>
                <p className="mt-2 max-w-md text-base leading-relaxed text-[#a9b3ae]"><LandingText>{s.body}</LandingText></p>
                <span className={`mt-3 inline-block rounded-md px-2 py-1 text-xs font-semibold ${WHO_STYLE[s.whoTone]}`}><LandingText>{s.who}</LandingText></span>
                {/* Phones: the screen sits under its own step. */}
                <div className="mx-auto mt-6 h-[520px] w-[260px] overflow-hidden rounded-[38px] bg-black p-2 lg:hidden" aria-hidden>
                  <div className="h-full overflow-hidden rounded-[30px]"><ScreenFor i={i} codeFilled={4} /></div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop: one sticky phone that always fits the screen. */}
          <div className="relative hidden lg:block" aria-hidden>
            <div className="sticky mx-auto aspect-[330/660] rounded-[46px] bg-[#060807] p-2.5 shadow-[0_50px_90px_-40px_rgba(0,0,0,.8),0_0_0_1px_#26302c]"
              style={{ height: "min(640px, calc(100vh - 112px - 48px))", top: "calc(112px + (100vh - 112px - min(640px, calc(100vh - 112px - 48px))) / 2)" }}>
              <span className="absolute left-1/2 top-[18px] z-10 h-6 w-[90px] -translate-x-1/2 rounded-[14px] bg-[#060807]" />
              {STEPS.map((_, i) => (
                <div key={i} className="absolute inset-2.5 overflow-hidden rounded-[37px] transition-all duration-500"
                  style={{ opacity: active === i ? 1 : 0, transform: active === i ? "none" : "translateY(14px) scale(.98)" }}>
                  <ScreenFor i={i} codeFilled={i === 3 ? code : 4} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
