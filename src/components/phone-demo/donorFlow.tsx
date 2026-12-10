"use client";

/* The story a logged-in donor sees: give an item from start to certificate, then give money.
   Real rule behind step 4: the GIVER's app shows the 6-digit code and the receiver types it in. */
import {
  Award, BadgeCheck, CalendarCheck, Camera, Check, HandHeart, IndianRupee, KeyRound, MapPin, MessageCircle, Package, QrCode,
} from "lucide-react";
import { Back, MainButton, Photo, SCREEN, Tap, type DemoFlow } from "./parts";

const NEEDS = [
  { t: "Warm clothes", by: "For a family of four", km: "1 km", photo: "/images/categories/clothing-v3.webp" },
  { t: "School books", by: "For Meera, class 6", km: "2 km", photo: "/images/categories/education-v3.webp" },
  { t: "Chairs", by: "For an elderly couple", km: "4 km", photo: "/images/categories/furniture-v3.webp" },
];

export const donorFlow: DemoFlow = {
  heading: "How giving works",
  sub: "From finding a need to getting your certificate.",
  bursts: [{ name: "burst-yes", x: 235, y: 130 }, { name: "burst-cert", x: 235, y: 190 }, { name: "burst-paid", x: 235, y: 255 }],
  steps: [
    { group: "Give an item", Icon: MapPin, title: "Find a need near you", desc: "See what people around you need. Our team has checked every one." },
    { Icon: Camera, title: "Offer your item", desc: "Add a photo, say what condition it is in, and send your offer." },
    { Icon: MessageCircle, title: "They say yes", desc: "Chat in the app and pick a time and a safe place to meet." },
    { Icon: KeyRound, title: "Meet and show your code", desc: "Your app shows a code. They type it in, so we know it reached them." },
    { Icon: Award, title: "Get your certificate", desc: "It has a QR code. Anyone can scan it to see your gift is real." },
    { group: "Give money", Icon: IndianRupee, title: "Help with money too", desc: "Give any amount to a checked fundraiser, then see how it was used." },
  ],
  objects: [
    { step: 0, img: "clothes", x: 450, y: 92, w: 128, at: 0.6, tilt: 8 },
    { step: 0, img: "teddy", x: 446, y: 480, w: 118, at: 1, tilt: -6 },
    { step: 1, img: "schoolbooks", x: 450, y: 94, w: 136, at: 1, tilt: 8 },
    { step: 1, img: "clothes", x: 38, y: 96, w: 80, at: 1.3, tilt: -10, back: true },
    { step: 2, img: "heart", x: 440, y: 92, w: 104, at: 0.9, tilt: 14 },
    { step: 2, img: "heart", x: 42, y: 112, w: 48, at: 1.2, tilt: -18, back: true },
    { step: 3, img: "box", x: 444, y: 490, w: 148, at: 0.6, tilt: -4 },
    { step: 3, img: "schoolbooks", x: 38, y: 100, w: 76, at: 1, tilt: -10, back: true },
    { step: 4, img: "medal", x: 444, y: 96, w: 92, at: 0.9, tilt: 10, drop: true },
    { step: 4, img: "heart", x: 42, y: 108, w: 56, at: 1.4, tilt: -14 },
    { step: 5, img: "coin", x: 40, y: 88, w: 84, at: 0.9, tilt: -14, drop: true },
    { step: 5, img: "coins", x: 440, y: 490, w: 112, at: 1.6, tilt: 6, drop: true },
    { step: 5, img: "heart", x: 440, y: 92, w: 92, at: 2.8, tilt: 12 },
  ],
  screens: [
    /* 1. Find a need near you */
    <div key="needs" className={SCREEN}>
      <p className="text-2xs font-bold">People who need help</p>
      <p className="mb-2 mt-0.5 flex items-center gap-1 text-4xs text-stone-500"><MapPin className="size-3 text-[var(--pa)]" /> Near Andheri, Mumbai</p>
      {NEEDS.map((n, i) => (
        <div key={n.t} data-a="d-need" className="relative mb-2 flex items-center gap-2.5 rounded-xl border border-stone-100 p-1.5">
          <Photo src={n.photo} className="size-[84px] shrink-0 rounded-lg" />
          <div className="min-w-0 pr-1">
            <p className="text-4xs font-bold leading-tight">{n.t}</p>
            <p className="mt-0.5 text-[8px] text-stone-500">{n.by}</p>
            <p className="mt-1 flex items-center gap-0.5 text-[8px] font-bold text-emerald-700"><BadgeCheck className="size-2.5" /> Checked</p>
            <p className="mt-0.5 text-[8px] text-stone-500">{n.km} away</p>
          </div>
          {i === 1 && <Tap name="d-tap-need" />}
        </div>
      ))}
      <div data-a="d-need" className="mt-auto flex items-center gap-2 rounded-xl bg-stone-50 p-2.5 text-4xs font-bold">
        <Package className="size-4 text-[var(--pa)]" /> Have something else? List it
      </div>
    </div>,

    /* 2. Offer your item */
    <div key="offer" className={`${SCREEN} relative`}>
      <Back>Offer your item</Back>
      <p className="mb-1 text-4xs font-bold">What are you giving?</p>
      <div className="mb-2 h-8 shrink-0 rounded-xl border border-stone-200 px-2.5 text-4xs leading-8">
        {[..."School books"].map((ch, i) => <span key={i} data-a="d-type">{ch}</span>)}
      </div>
      <div className="relative mb-3 flex h-[128px] shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-2 border-dashed border-stone-200 text-4xs font-bold text-stone-500">
        <Camera className="size-5" /> Add a photo
        <Tap name="d-tap-photo" />
        <div data-a="d-photo" className="absolute inset-0 opacity-0"><Photo src="/images/categories/education-v3.webp" className="size-full" /></div>
      </div>
      <p className="mb-1.5 text-4xs font-bold">Condition</p>
      <div className="flex gap-1.5 text-4xs font-bold">
        <span className="rounded-full bg-[var(--pa)] px-3 py-1.5 text-white">Good</span>
        <span className="rounded-full border border-stone-200 px-3 py-1.5">Like new</span>
      </div>
      <div className="mb-3 mt-3 rounded-xl bg-stone-50 p-2.5">
        <p className="text-[8px] text-stone-500">Going to</p>
        <p className="mt-0.5 text-4xs font-bold">Meera, class 6</p>
        <p className="mt-0.5 flex items-center gap-1 text-[8px] text-stone-500"><MapPin className="size-2.5 text-[var(--pa)]" /> Andheri, 2 km away</p>
      </div>
      <MainButton tap="d-tap-offer">Send offer</MainButton>
      <div data-a="d-sent" className="absolute inset-x-3 top-3 flex items-center gap-2 rounded-xl bg-stone-900 p-2.5 text-4xs font-bold text-white opacity-0">
        <Check className="size-4 text-emerald-400" /> Your offer is sent
      </div>
    </div>,

    /* 3. They say yes */
    <div key="yes" className={SCREEN}>
      <Back>Meera&apos;s family</Back>
      <div data-a="d-yes" className="mb-3 flex items-center gap-2 rounded-xl bg-emerald-50 p-2.5">
        <span data-a="d-yes-tick" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-4" strokeWidth={3} /></span>
        <div><p className="text-4xs font-bold text-emerald-900">They said yes</p><p className="text-[8px] text-emerald-800">School books for Meera</p></div>
      </div>
      <div className="flex flex-col gap-2 text-4xs leading-snug">
        <p data-a="d-chat" className="max-w-[82%] self-start rounded-2xl rounded-bl-md bg-stone-100 px-3 py-2">Thank you so much! Can we meet on Saturday?</p>
        <p data-a="d-chat" className="max-w-[82%] self-end rounded-2xl rounded-br-md bg-[var(--pa)] px-3 py-2 text-white">Yes. 4 pm at Andheri station?</p>
        <p data-a="d-chat" className="max-w-[82%] self-start rounded-2xl rounded-bl-md bg-stone-100 px-3 py-2">Perfect. See you there.</p>
      </div>
      <div data-a="d-plan" className="mt-auto rounded-xl border border-stone-200 p-2.5">
        <p className="flex items-center gap-1.5 text-4xs font-bold"><CalendarCheck className="size-3.5 text-[var(--pa)]" /> Saturday, 4 pm</p>
        <p className="mt-1 flex items-center gap-1.5 text-[8px] text-stone-500"><MapPin className="size-3 text-[var(--pa)]" /> Andheri station</p>
      </div>
    </div>,

    /* 4. Meet and show your code */
    <div key="meet" className={SCREEN}>
      <Back>Hand it over</Back>
      <div className="mb-3 flex items-center gap-2 rounded-xl bg-stone-50 p-2.5">
        <MapPin className="size-3.5 text-[var(--pa)]" />
        <div><p className="text-4xs font-bold">Andheri station</p><p className="text-[8px] text-stone-500">Saturday, 4 pm</p></div>
      </div>
      <MainButton tap="d-tap-code">Show my code</MainButton>
      <div data-a="d-codebox" className="mt-3 rounded-2xl bg-stone-50 px-2.5 py-3 text-center">
        <p className="mb-2 text-4xs text-stone-500">Show this to Meera&apos;s family</p>
        <div className="grid grid-cols-6 gap-1">
          {[..."482916"].map((d, i) => (
            <span key={i} className="flex h-9 items-center justify-center rounded-lg bg-white text-xs font-bold shadow-sm"><span data-a="d-digit">{d}</span></span>
          ))}
        </div>
      </div>
      <div className="mt-3 grid gap-1.5">
        {["They typed your code", "Item handed over"].map((t) => (
          <div key={t} data-a="d-ok" className="flex items-center gap-2 rounded-xl bg-emerald-50 p-2.5 text-4xs font-bold text-emerald-900">
            <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-2.5" strokeWidth={4} /></span>{t}
          </div>
        ))}
      </div>
      <Photo src="/images/categories/education-v3.webp" className="mt-3 min-h-0 w-full flex-1 rounded-xl" />
    </div>,

    /* 5. Get your certificate */
    <div key="cert" className={SCREEN}>
      <Back>Your certificate</Back>
      <div data-a="d-cert" className="rounded-2xl bg-[#f6eddf] p-1.5">
        <div className="flex flex-col items-center rounded-xl border border-[#d9c19c] bg-[#fffdf9] px-3 py-5 text-center">
          <Award className="mb-2 size-11 text-[var(--pa)]" strokeWidth={1.5} />
          <p className="text-sm font-bold">Thank you</p>
          <p className="mt-1 text-4xs leading-snug text-stone-600">Your school books reached Meera</p>
          <span className="relative mt-4 overflow-hidden rounded-lg bg-white p-2 shadow-sm">
            <QrCode className="size-16 text-stone-900" strokeWidth={1.4} />
            <span data-a="d-scan" className="absolute inset-x-1 top-1 h-0.5 rounded-full bg-emerald-500 opacity-0" />
          </span>
          <p data-a="d-real" className="mt-2 flex items-center gap-1 text-[8px] font-bold text-emerald-700"><BadgeCheck className="size-2.5" /> This gift is real</p>
        </div>
      </div>
      <div className="mt-auto"><MainButton tap="d-tap-down">Save certificate</MainButton></div>
    </div>,

    /* 6. Help with money too */
    <div key="pay" className={`${SCREEN} relative`}>
      <Back>Help Asha</Back>
      <Photo src="/images/money-donation/healthcare.webp" className="mb-2.5 h-[120px] w-full shrink-0 rounded-xl" />
      <p className="text-2xs font-bold">Surgery for Asha&apos;s knee</p>
      <p className="mb-1.5 mt-0.5 text-[8px] text-stone-500"><b className="text-stone-800">₹62,400</b> of ₹90,000</p>
      <div className="mb-3 h-1 shrink-0 overflow-hidden rounded-full bg-stone-100"><div data-a="d-bar" className="h-full w-[69%] origin-left rounded-full bg-[var(--pa)]" /></div>
      <div className="mb-2.5 grid grid-cols-2 gap-1.5 text-center text-4xs font-bold">
        {["₹250", "₹500", "₹1,000", "Other"].map((a, i) => (
          <div key={a} className="relative rounded-xl border border-stone-200 py-2">
            {a}
            {i === 1 && (<><span data-a="d-amount" className="absolute -inset-px rounded-xl bg-[var(--pa)] py-2 text-white opacity-0">{a}</span><Tap name="d-tap-amount" /></>)}
          </div>
        ))}
      </div>
      <MainButton tap="d-tap-pay">Give ₹500</MainButton>
      <div className="mt-auto flex items-center gap-2 rounded-xl bg-stone-50 p-2.5 text-4xs font-bold"><HandHeart className="size-4 text-[var(--pa)]" /> We send you updates</div>
      <div data-a="d-paid" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white opacity-0">
        <span data-a="d-paid-tick" className="flex size-14 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-7" strokeWidth={3} /></span>
        <p className="text-xs font-bold">₹500 paid</p>
        <p className="text-4xs text-stone-500">Thank you for helping Asha</p>
      </div>
    </div>,
  ],
  direct: ({ tl, $, at, rise, tap, show, pop, burst }) => {
    rise("d-need", at(0, 0.15));
    tap("d-tap-need", at(0, 3.2));

    tl.fromTo($("d-type"), { opacity: 0 }, { opacity: 1, duration: 0.01, stagger: 0.06 }, at(1, 0.4));
    tap("d-tap-photo", at(1, 1.2));
    tl.fromTo($("d-photo"), { opacity: 0, scale: 1.1 }, { opacity: 1, scale: 1, duration: 0.7 }, at(1, 1.65));
    tap("d-tap-offer", at(1, 2.7));
    tl.fromTo($("d-sent"), { y: -28, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6 }, at(1, 3.25));

    rise("d-yes", at(2, 0.2));
    pop("d-yes-tick", at(2, 0.4));
    burst("burst-yes", at(2, 0.55));
    tl.fromTo($("d-chat"), { y: 14, scale: 0.92, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.55, stagger: 0.7, ease: "back.out(1.4)" }, at(2, 0.9));
    rise("d-plan", at(2, 3.1));

    tap("d-tap-code", at(3, 0.6));
    rise("d-codebox", at(3, 1.1));
    tl.fromTo($("d-digit"), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.1 }, at(3, 1.3));
    tl.fromTo($("d-ok"), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.55 }, at(3, 2.5));

    tl.fromTo($("d-cert"), { opacity: 0, y: 50, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.9 }, at(4, 0.15));
    burst("burst-cert", at(4, 0.8));
    tl.fromTo($("d-scan"), { y: 0, opacity: 0 }, { keyframes: [{ opacity: 1, duration: 0.15 }, { y: 70, duration: 0.8, ease: "sine.inOut" }, { opacity: 0, duration: 0.2 }] }, at(4, 1.4));
    pop("d-real", at(4, 2.4));
    tap("d-tap-down", at(4, 3.2));

    tl.fromTo($("d-bar"), { scaleX: 0 }, { scaleX: 1, duration: 1 }, at(5, 0.3));
    tap("d-tap-amount", at(5, 0.9));
    show("d-amount", at(5, 1.2));
    tap("d-tap-pay", at(5, 2));
    show("d-paid", at(5, 2.6));
    pop("d-paid-tick", at(5, 2.65));
    burst("burst-paid", at(5, 2.75));
  },
};
