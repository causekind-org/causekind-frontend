"use client";

/* The story a visitor who is not logged in sees: give money, then give items. */
import {
  Award, BadgeCheck, Camera, Check, HandHeart, IndianRupee, MapPin, Package, ReceiptIndianRupee, Search, ShieldCheck,
} from "lucide-react";
import { Back, MainButton, Photo, SCREEN, Tap, type DemoFlow } from "./parts";

function Tabs({ items }: { items?: boolean }) {
  return (
    <div className="relative mb-2.5 grid grid-cols-2 rounded-full bg-stone-100 p-0.5 text-center text-4xs font-bold">
      <span data-a={items ? "pill-items" : undefined} className={`absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-white shadow-sm`} />
      <span className={`relative py-1.5 ${items ? "text-stone-500" : "text-stone-900"}`}>Give money</span>
      <span className={`relative py-1.5 ${items ? "text-stone-900" : "text-stone-500"}`}>Give items</span>
    </div>
  );
}

const FUNDRAISERS = [
  { t: "College fees for Imran", raised: "₹18,000", goal: "₹45,000", pct: 40, photo: "/images/phone-demo/college-fees.webp" },
  { t: "Surgery for Asha's knee", raised: "₹62,400", goal: "₹90,000", pct: 69, photo: "/images/money-donation/healthcare.webp" },
  { t: "Heart care for Raju", raised: "₹35,500", goal: "₹60,000", pct: 59, photo: "/images/medical-2.webp" },
];

const NEEDS = [
  { t: "Warm clothes", by: "For a family of four", photo: "/images/categories/clothing-v3.webp" },
  { t: "School books", by: "For Meera, class 6", photo: "/images/categories/education-v3.webp" },
  { t: "Chairs", by: "For an elderly couple", photo: "/images/categories/furniture-v3.webp" },
];

export const guestFlow: DemoFlow = {
  heading: "Giving is easy. Here's how.",
  sub: "Give money or give things you don't use. Just a few simple steps.",
  bursts: [{ name: "burst-paid", x: 235, y: 255 }, { name: "burst-cert", x: 235, y: 400 }],
  objects: [
  { step: 0, img: "heart", x: 436, y: 92, w: 112, at: 0.5, tilt: 14 },
  { step: 0, img: "heart", x: 44, y: 112, w: 48, at: 0.8, tilt: -18, back: true },
  { step: 1, img: "coin", x: 40, y: 88, w: 88, at: 1.3, tilt: -14, drop: true },
  { step: 1, img: "coin", x: 448, y: 78, w: 58, at: 1.5, tilt: 18, drop: true, back: true },
  { step: 1, img: "coins", x: 440, y: 548, w: 116, at: 2.3, tilt: 6, drop: true },
  { step: 2, img: "receipt", x: 452, y: 98, w: 128, at: 0.6, tilt: 10 },
  { step: 2, img: "heart", x: 42, y: 108, w: 56, at: 1.1, tilt: -14, back: true },
  { step: 3, img: "clothes", x: 450, y: 92, w: 132, at: 0.8, tilt: 8 },
  { step: 3, img: "teddy", x: 446, y: 540, w: 128, at: 1.2, tilt: -6 },
  { step: 4, img: "schoolbooks", x: 450, y: 94, w: 136, at: 1, tilt: 8 },
  { step: 4, img: "clothes", x: 38, y: 96, w: 84, at: 1.3, tilt: -10, back: true },
  { step: 5, img: "box", x: 442, y: 548, w: 158, at: 0.5, tilt: -4 },
  { step: 5, img: "medal", x: 444, y: 92, w: 88, at: 2.6, tilt: 10, drop: true },
  { step: 5, img: "heart", x: 42, y: 108, w: 58, at: 2.9, tilt: -14 },
],
  steps: [
  { group: "Give money", Icon: Search, title: "Find a fundraiser", desc: "Each one is for a real person. Our team checks their story and papers first." },
  { Icon: IndianRupee, title: "Pick an amount and pay", desc: "Give any amount by UPI, card or net banking. It takes about a minute." },
  { Icon: ReceiptIndianRupee, title: "See where it went", desc: "You get a receipt, then updates with proof of how the money was used." },
  { group: "Give items", Icon: MapPin, title: "Find a need near you", desc: "See what people around you need: clothes, books, furniture and more." },
  { Icon: Camera, title: "Offer your item", desc: "Add a photo and send your offer. Giving items is always free." },
  { Icon: HandHeart, title: "Meet and hand it over", desc: "You both confirm with a code. Then you get a certificate." },
],
  screens: [
  /* 1. Find a fundraiser */
  <div key="find" className={SCREEN}>
    <Tabs />
    <div className="relative min-h-0 flex-1 overflow-hidden">
      {FUNDRAISERS.map((c, i) => (
        <div key={c.t} data-a="fund-card" className="relative mb-2 overflow-hidden rounded-xl border border-stone-100 bg-white">
          <Photo src={c.photo} className="h-16 w-full" />
          <div className="p-2">
            <div className="mb-1 flex items-center justify-between gap-1 text-4xs font-bold">
              {c.t} <BadgeCheck className="size-3 shrink-0 text-emerald-600" />
            </div>
            <div className="mb-1 h-1 overflow-hidden rounded-full bg-stone-100">
              <div data-a="fund-bar" className="h-full origin-left rounded-full bg-[var(--pa)]" style={{ width: `${c.pct}%` }} />
            </div>
            <p className="text-[8px] text-stone-500"><b className="text-stone-800">{c.raised}</b> of {c.goal}</p>
          </div>
          {i === 1 && <Tap name="tap-fund" />}
        </div>
      ))}
    </div>
  </div>,

  /* 2. Pick an amount and pay */
  <div key="pay" className={`${SCREEN} relative`}>
    <Back>Help Asha</Back>
    <p className="text-2xs font-bold">Surgery for Asha&apos;s knee</p>
    <p className="mb-1.5 mt-0.5 text-[8px] text-stone-500"><b className="text-stone-800">₹62,400</b> of ₹90,000</p>
    <div className="mb-3 h-1 shrink-0 overflow-hidden rounded-full bg-stone-100"><div className="h-full w-[69%] rounded-full bg-[var(--pa)]" /></div>
    <p className="mb-1.5 text-4xs font-bold">How much?</p>
    <div className="mb-2.5 grid grid-cols-2 gap-1.5 text-center text-4xs font-bold">
      {["₹250", "₹500", "₹1,000", "Other"].map((a, i) => (
        <div key={a} className="relative rounded-xl border border-stone-200 py-2">
          {a}
          {i === 2 && (
            <>
              <span data-a="amount-on" className="absolute -inset-px rounded-xl bg-[var(--pa)] py-2 text-white opacity-0">{a}</span>
              <Tap name="tap-amount" />
            </>
          )}
        </div>
      ))}
    </div>
    <MainButton tap="tap-pay">Give ₹1,000</MainButton>
    <div className="mt-2.5 flex items-center justify-between rounded-xl border border-stone-200 px-2.5 py-2">
      <div>
        <p className="text-4xs font-bold">Pay by UPI</p>
        <p className="text-[8px] text-stone-500">Or card, or net banking</p>
      </div>
      <ShieldCheck className="size-3.5 text-emerald-600" />
    </div>
    <Photo src="/images/money-donation/healthcare.webp" className="mt-2.5 min-h-0 w-full flex-1 rounded-xl" />
    <div data-a="paid" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white opacity-0">
      <span data-a="paid-tick" className="flex size-14 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-7" strokeWidth={3} /></span>
      <p className="text-xs font-bold">₹1,000 paid</p>
      <p className="text-4xs text-stone-500">Thank you for helping Asha</p>
    </div>
  </div>,

  /* 3. See where it went */
  <div key="update" className={SCREEN}>
    <Back>Asha&apos;s updates</Back>
    <div data-a="upd" className="mb-2 rounded-xl border border-stone-100 p-2.5">
      <div className="mb-1 flex justify-between text-4xs font-bold"><span>₹90,000 raised</span><span className="text-emerald-700">Goal reached</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-stone-100"><div data-a="goal-bar" className="h-full origin-left rounded-full bg-emerald-600" /></div>
    </div>
    <div data-a="upd" className="mb-2 overflow-hidden rounded-xl border border-stone-100">
      <Photo src="/images/medical-2.webp" className="h-28 w-full" />
      <div className="p-2.5">
        <p className="text-3xs font-bold">Asha&apos;s surgery is done</p>
        <p className="mt-0.5 text-4xs leading-snug text-stone-500">She is resting at home. The hospital bill is added below.</p>
      </div>
    </div>
    <div data-a="upd" className="mb-2 flex items-center gap-2 rounded-xl border border-stone-100 p-2.5">
      <ShieldCheck className="size-4 text-emerald-600" /><span className="text-4xs font-bold">Hospital bill checked</span>
    </div>
    <div data-a="upd" className="flex items-center gap-2 rounded-xl border border-stone-100 p-2.5">
      <ReceiptIndianRupee className="size-4 text-[var(--pa)]" /><span className="text-4xs font-bold">Your receipt is in your email</span>
    </div>
  </div>,

  /* 4. Find a need near you */
  <div key="needs" className={SCREEN}>
    <Tabs items />
    <p className="mb-2 flex items-center gap-1 text-4xs text-stone-500"><MapPin className="size-3 text-[var(--pa)]" /> Needs near Andheri, Mumbai</p>
    {NEEDS.map((n, i) => (
      <div key={n.t} data-a="need-card" className="relative mb-2 flex items-center gap-2.5 rounded-xl border border-stone-100 p-1.5">
        <Photo src={n.photo} className="size-[84px] shrink-0 rounded-lg" />
        <div className="min-w-0 pr-1">
          <p className="text-4xs font-bold leading-tight">{n.t}</p>
          <p className="mt-0.5 text-[8px] text-stone-500">{n.by}</p>
          <p className="mt-1 flex items-center gap-0.5 text-[8px] font-bold text-emerald-700"><BadgeCheck className="size-2.5" /> Checked</p>
        </div>
        {i === 1 && <Tap name="tap-need" />}
      </div>
    ))}
  </div>,

  /* 5. Offer your item */
  <div key="offer" className={`${SCREEN} relative`}>
    <Back>Offer your item</Back>
    <p className="mb-1 text-4xs font-bold">What are you giving?</p>
    <div className="mb-2 h-8 shrink-0 rounded-xl border border-stone-200 px-2.5 text-4xs leading-8">
      {[..."School books"].map((ch, i) => <span key={i} data-a="type">{ch}</span>)}
    </div>
    <div className="relative mb-2 flex h-[104px] shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-2 border-dashed border-stone-200 text-4xs font-bold text-stone-500">
      <Camera className="size-5" /> Add a photo
      <Tap name="tap-photo" />
      <div data-a="photo" className="absolute inset-0 opacity-0"><Photo src="/images/categories/education-v3.webp" className="size-full" /></div>
    </div>
    <MainButton tap="tap-offer">Send offer</MainButton>
    <p className="mb-1.5 mt-4 text-4xs font-bold">Condition</p>
    <div className="flex gap-1.5 text-4xs font-bold">
      <span className="rounded-full bg-[var(--pa)] px-3 py-1.5 text-white">Good</span>
      <span className="rounded-full border border-stone-200 px-3 py-1.5">Like new</span>
    </div>
    <div className="mt-4 rounded-xl bg-stone-50 p-2.5">
      <p className="text-[8px] text-stone-500">Going to</p>
      <p className="mt-0.5 text-4xs font-bold">Meera, class 6</p>
      <p className="mt-0.5 flex items-center gap-1 text-[8px] text-stone-500"><MapPin className="size-2.5 text-[var(--pa)]" /> Andheri, Mumbai</p>
    </div>
    <div data-a="sent" className="absolute inset-x-3 top-3 flex items-center gap-2 rounded-xl bg-stone-900 p-2.5 text-4xs font-bold text-white opacity-0">
      <Package className="size-4 text-orange-300" /> Meera&apos;s family got your offer
    </div>
  </div>,

  /* 6. Meet and hand it over */
  <div key="meet" className={SCREEN}>
    <Back>Hand it over</Back>
    <div className="mb-3 flex items-center gap-2 rounded-xl bg-stone-50 p-2.5">
      <MapPin className="size-3.5 text-[var(--pa)]" />
      <div><p className="text-4xs font-bold">Andheri station</p><p className="text-[8px] text-stone-500">Saturday, 4 pm</p></div>
    </div>
    <p className="mb-2 text-center text-4xs text-stone-500">Enter the code when you meet</p>
    <div className="mb-3 grid grid-cols-6 gap-1">
      {[..."482916"].map((d, i) => (
        <span key={i} className="flex h-9 items-center justify-center rounded-lg border border-stone-200 text-xs font-bold"><span data-a="digit">{d}</span></span>
      ))}
    </div>
    <MainButton tap="tap-confirm">Confirm</MainButton>
    <div className="mt-2.5 grid grid-cols-2 gap-1.5">
      {["You", "Meera's family"].map((t) => (
        <div key={t} data-a="confirm" className="flex items-center gap-1.5 rounded-xl bg-emerald-50 p-2 text-[8px] font-bold text-emerald-900">
          <span className="flex size-3.5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-2" strokeWidth={4} /></span>{t}
        </div>
      ))}
    </div>
    <div data-a="cert" className="mt-auto rounded-2xl bg-[#f6eddf] p-1.5">
      <div className="flex flex-col items-center rounded-xl border border-[#d9c19c] bg-[#fffdf9] px-3 py-4 text-center">
        <Award className="mb-2 size-9 text-[var(--pa)]" strokeWidth={1.5} />
        <p className="text-xs font-bold">Thank you</p>
        <p className="mt-1 text-4xs leading-snug text-stone-600">Your school books reached Meera</p>
        <p className="mt-2.5 text-[8px] font-bold text-[var(--pa)]">CauseKind certificate</p>
      </div>
    </div>
  </div>,
],
  direct: ({ tl, $, at, rise, tap, burst }) => {
  rise("fund-card", at(0, 0.15));
  tl.fromTo($("fund-bar"), { scaleX: 0 }, { scaleX: 1, duration: 1, stagger: 0.15 }, at(0, 0.6));
  tap("tap-fund", at(0, 3.3));

  tap("tap-amount", at(1, 0.9));
  tl.fromTo($("amount-on"), { opacity: 0 }, { opacity: 1, duration: 0.25 }, at(1, 1.2));
  tap("tap-pay", at(1, 2.1));
  tl.fromTo($("paid"), { opacity: 0 }, { opacity: 1, duration: 0.3 }, at(1, 2.75));
  tl.fromTo($("paid-tick"), { scale: 0.4 }, { scale: 1, ease: "back.out(1.8)" }, at(1, 2.8));

  tl.fromTo($("upd"), { y: 18, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.45 }, at(2, 0.3));
  tl.fromTo($("goal-bar"), { scaleX: 0.7 }, { scaleX: 1, duration: 1 }, at(2, 0.6));

  tl.fromTo($("pill-items"), { xPercent: 0, x: 0 }, { xPercent: 100, x: 0, duration: 0.55, ease: "power2.inOut" }, at(3, 0.15));
  rise("need-card", at(3, 0.2));
  tap("tap-need", at(3, 3.3));

  tap("tap-photo", at(4, 0.7));
  tl.fromTo($("photo"), { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1 }, at(4, 1.2));
  tl.fromTo($("type"), { opacity: 0 }, { opacity: 1, duration: 0.01, stagger: 0.07 }, at(4, 1.6));
  tap("tap-offer", at(4, 2.75));
  tl.fromTo($("sent"), { y: -24, opacity: 0 }, { y: 0, opacity: 1 }, at(4, 3.3));

  tl.fromTo($("digit"), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.25, stagger: 0.13 }, at(5, 0.5));
  tap("tap-confirm", at(5, 1.45));
  tl.fromTo($("confirm"), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.3 }, at(5, 1.95));
  tl.fromTo($("cert"), { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.7 }, at(5, 2.6));


  burst("burst-paid", at(1, 2.85));
  burst("burst-cert", at(5, 3));
  },
};
