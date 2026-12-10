"use client";

/* The story a logged-in donee (person asking for help) sees, in navy.
   Real rule behind step 5: the giver shows a 6-digit code, the donee types it in. */
import {
  BadgeCheck, Bell, Check, FileCheck2, Gift, Heart, IdCard, KeyRound, MapPin, PackageCheck, PenLine, ShieldCheck, Star, UserRoundCheck,
} from "lucide-react";
import { Back, MainButton, Photo, SCREEN, Tap, type DemoFlow } from "./parts";

const CHECKS = ["Your details", "Your ID and address", "What you need"];

export const doneeFlow: DemoFlow = {
  heading: "How getting help works",
  sub: "From asking to holding it in your hands. It is always free.",
  bursts: [{ name: "burst-ok", x: 235, y: 380 }, { name: "burst-yes", x: 235, y: 430 }, { name: "burst-got", x: 235, y: 130 }],
  steps: [
    { group: "Ask for help", Icon: UserRoundCheck, title: "Fill in your details once", desc: "Add your name, address and ID. We save them for next time." },
    { Icon: PenLine, title: "Ask for what you need", desc: "Tell us the item, how many, and why it will help you." },
    { Icon: ShieldCheck, title: "We check it", desc: "Our team reads your request. Then we look for a giver near you." },
    { group: "Get your item", Icon: Gift, title: "Someone offers it", desc: "See the photo and the condition. You choose to say yes or no." },
    { Icon: KeyRound, title: "Meet and type the code", desc: "The giver shows you a code. Type it in when you get the item." },
    { Icon: Heart, title: "Say thank you", desc: "Tell us it is all good and send the giver a kind word." },
  ],
  objects: [
    { step: 0, img: "heart", x: 440, y: 96, w: 96, at: 0.7, tilt: 14 },
    { step: 0, img: "heart", x: 42, y: 112, w: 46, at: 1, tilt: -18, back: true },
    { step: 1, img: "schoolbooks", x: 450, y: 94, w: 136, at: 0.9, tilt: 8 },
    { step: 1, img: "teddy", x: 40, y: 100, w: 66, at: 1.2, tilt: -10, back: true },
    { step: 2, img: "medal", x: 444, y: 96, w: 88, at: 2.4, tilt: 10, drop: true },
    { step: 2, img: "heart", x: 42, y: 112, w: 48, at: 1, tilt: -14, back: true },
    { step: 3, img: "schoolbooks", x: 448, y: 490, w: 132, at: 0.7, tilt: -6 },
    { step: 3, img: "heart", x: 440, y: 92, w: 92, at: 2.8, tilt: 12 },
    { step: 4, img: "box", x: 444, y: 490, w: 148, at: 0.6, tilt: -4 },
    { step: 4, img: "schoolbooks", x: 38, y: 100, w: 76, at: 1, tilt: -10, back: true },
    { step: 5, img: "heart", x: 440, y: 92, w: 112, at: 0.8, tilt: 14 },
    { step: 5, img: "heart", x: 42, y: 108, w: 58, at: 1.1, tilt: -14 },
    { step: 5, img: "teddy", x: 446, y: 480, w: 116, at: 1.5, tilt: -6 },
  ],
  screens: [
    /* 1. Fill in your details once */
    <div key="details" className={SCREEN}>
      <Back>My details</Back>
      {[["Full name", "Sunita Pawar"], ["Where you live", "Andheri, Mumbai"]].map(([l, v]) => (
        <div key={l} data-a="r-field" className="mb-2.5">
          <p className="mb-1 text-[8px] text-stone-500">{l}</p>
          <div className="flex h-9 items-center justify-between rounded-xl border border-stone-200 px-2.5 text-4xs font-bold">{v}<Check data-a="r-tick" className="size-3.5 text-emerald-600" strokeWidth={3} /></div>
        </div>
      ))}
      <p data-a="r-field" className="mb-1 text-[8px] text-stone-500">Your ID</p>
      <div data-a="r-field" className="relative mb-3 flex h-[120px] shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-2 border-dashed border-stone-200 text-4xs font-bold text-stone-500">
        <IdCard className="size-6" /> Add a photo of your ID
        <Tap name="r-tap-id" />
        <div data-a="r-id" className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-emerald-50 text-emerald-900 opacity-0"><FileCheck2 className="size-7 text-emerald-600" /> ID added</div>
      </div>
      <div className="mb-3 rounded-xl bg-stone-50 p-2.5">
        <p className="mb-1.5 text-4xs font-bold">Your details</p>
        <div className="h-1.5 overflow-hidden rounded-full bg-stone-200"><div data-a="r-bar" className="h-full origin-left rounded-full bg-[var(--pa)]" /></div>
      </div>
      <div className="mt-auto"><MainButton tap="r-tap-save">Save my details</MainButton></div>
    </div>,

    /* 2. Ask for what you need */
    <div key="ask" className={`${SCREEN} relative`}>
      <Back>Ask for help</Back>
      <p className="mb-1 text-4xs font-bold">What do you need?</p>
      <div className="mb-3 h-9 shrink-0 rounded-xl border border-stone-200 px-2.5 text-4xs leading-9">
        {[..."School books"].map((ch, i) => <span key={i} data-a="r-type">{ch}</span>)}
      </div>
      <p className="mb-1 text-4xs font-bold">How many?</p>
      <div className="mb-3 flex gap-1.5 text-4xs font-bold">
        {["1", "2", "3", "More"].map((n, i) => (
          <span key={n} className="relative rounded-full border border-stone-200 px-3.5 py-1.5">{n}
            {i === 2 && (<><span data-a="r-qty" className="absolute -inset-px rounded-full bg-[var(--pa)] px-3.5 py-1.5 text-white opacity-0">{n}</span><Tap name="r-tap-qty" /></>)}
          </span>
        ))}
      </div>
      <p className="mb-1 text-4xs font-bold">Why do you need it?</p>
      <div className="mb-3 rounded-xl border border-stone-200 p-2.5 text-4xs leading-relaxed">
        {"My daughter Meera starts class 6 next month.".split(" ").map((w, i) => <span key={i} data-a="r-why">{w} </span>)}
      </div>
      <Photo src="/images/categories/education-v3.webp" className="mb-3 min-h-0 w-full flex-1 rounded-xl" />
      <MainButton tap="r-tap-send">Send my request</MainButton>
      <div data-a="r-sent" className="absolute inset-x-3 top-3 flex items-center gap-2 rounded-xl bg-stone-900 p-2.5 text-4xs font-bold text-white opacity-0">
        <Check className="size-4 text-emerald-400" /> We got your request
      </div>
    </div>,

    /* 3. We check it */
    <div key="check" className={SCREEN}>
      <Back>My request</Back>
      <div className="mb-3 flex items-center gap-2.5 rounded-xl border border-stone-100 p-1.5">
        <Photo src="/images/categories/education-v3.webp" className="size-14 shrink-0 rounded-lg" />
        <div><p className="text-4xs font-bold">School books</p><p className="mt-0.5 text-[8px] text-stone-500">3 books, for Meera</p></div>
      </div>
      <p className="mb-2 text-4xs font-bold">Our team is checking</p>
      {CHECKS.map((c) => (
        <div key={c} className="mb-2 flex items-center gap-2.5 rounded-xl bg-stone-50 p-2.5 text-4xs font-bold">
          <span className="relative size-5 shrink-0 rounded-full border-2 border-stone-200">
            <span data-a="r-check" className="absolute -inset-0.5 flex items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-3" strokeWidth={4} /></span>
          </span>{c}
        </div>
      ))}
      <div data-a="r-approved" className="mt-auto rounded-2xl bg-emerald-50 p-3.5 text-center">
        <span data-a="r-approved-tick" className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-emerald-600 text-white"><ShieldCheck className="size-6" /></span>
        <p className="text-2xs font-bold text-emerald-950">Your request is checked</p>
        <p className="mt-1 text-4xs text-emerald-900">We are looking for a giver near you</p>
      </div>
    </div>,

    /* 4. Someone offers it */
    <div key="offered" className={`${SCREEN} relative`}>
      <div data-a="r-ping" className="mb-2.5 flex items-center gap-2 rounded-xl bg-[var(--pa)] p-2.5 text-4xs font-bold text-white"><Bell className="size-4" /> Good news! Someone has books</div>
      <div data-a="r-offer" className="overflow-hidden rounded-2xl border border-stone-200">
        <Photo src="/images/categories/education-v3.webp" className="h-[150px] w-full" />
        <div className="p-3">
          <p className="text-2xs font-bold">School books</p>
          <p className="mt-1 flex items-center gap-1 text-[8px] text-stone-500"><MapPin className="size-2.5 text-[var(--pa)]" /> From Rahul, 2 km away</p>
          <div className="mt-2 flex gap-1.5 text-[8px] font-bold"><span className="rounded-full bg-stone-100 px-2.5 py-1">Good condition</span><span className="flex items-center gap-0.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800"><BadgeCheck className="size-2.5" /> Free</span></div>
        </div>
      </div>
      <div className="mt-auto grid gap-1.5">
        <MainButton tap="r-tap-yes">Yes, I want it</MainButton>
        <div className="flex h-8 items-center justify-center rounded-full border border-stone-200 text-4xs font-bold text-stone-600">No, thank you</div>
      </div>
      <div data-a="r-yes" className="absolute inset-x-3 bottom-5 flex flex-col items-center gap-1.5 rounded-2xl bg-emerald-50 p-4 ring-8 ring-white text-center opacity-0">
        <span data-a="r-yes-tick" className="flex size-10 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-5" strokeWidth={3} /></span>
        <p className="text-2xs font-bold text-emerald-950">You said yes</p>
        <p className="text-4xs text-emerald-900">Now chat and pick a time to meet</p>
      </div>
    </div>,

    /* 5. Meet and type the code */
    <div key="code" className={SCREEN}>
      <Back>Get your item</Back>
      <div className="mb-3 flex items-center gap-2 rounded-xl bg-stone-50 p-2.5">
        <MapPin className="size-3.5 text-[var(--pa)]" />
        <div><p className="text-4xs font-bold">Andheri station</p><p className="text-[8px] text-stone-500">Saturday, 4 pm</p></div>
      </div>
      <Photo src="/images/categories/education-v3.webp" className="mb-3 h-[110px] w-full shrink-0 rounded-xl" />
      <p className="mb-2 text-center text-4xs text-stone-500">Ask Rahul for the code and type it here</p>
      <div className="mb-3 grid grid-cols-6 gap-1">
        {[..."482916"].map((d, i) => (
          <span key={i} className="flex h-10 items-center justify-center rounded-lg border border-stone-200 text-xs font-bold"><span data-a="r-digit">{d}</span></span>
        ))}
      </div>
      <MainButton tap="r-tap-got">I got it</MainButton>
      <div className="mt-auto grid gap-1.5">
        {["The code is right", "Item received"].map((t) => (
          <div key={t} data-a="r-ok" className="flex items-center gap-2 rounded-xl bg-emerald-50 p-2.5 text-4xs font-bold text-emerald-900">
            <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-2.5" strokeWidth={4} /></span>{t}
          </div>
        ))}
      </div>
    </div>,

    /* 6. Say thank you */
    <div key="thanks" className={SCREEN}>
      <Back>All done</Back>
      <div className="mb-4 mt-3 flex flex-col items-center text-center">
        <span data-a="r-done" className="flex size-16 items-center justify-center rounded-full bg-[var(--pa)] text-white"><PackageCheck className="size-8" strokeWidth={1.6} /></span>
        <p data-a="r-line" className="mt-3 text-xs font-bold">You have your books</p>
        <p data-a="r-line" className="mt-1 text-4xs text-stone-500">How was everything?</p>
      </div>
      <div className="mb-4 flex justify-center gap-1.5">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className="relative size-7 text-stone-200"><Star className="absolute inset-0 size-7 fill-current" strokeWidth={0} /><Star data-a="r-star" className="absolute inset-0 size-7 fill-[#e6a93b] text-[#e6a93b]" strokeWidth={0} /></span>
        ))}
      </div>
      <div data-a="r-line" className="rounded-xl border border-stone-200 p-2.5 text-4xs leading-relaxed">
        {"Thank you, Rahul. Meera is so happy!".split(" ").map((w, i) => <span key={i} data-a="r-note">{w} </span>)}
      </div>
      <div className="mt-3"><MainButton tap="r-tap-thanks">Send thank you</MainButton></div>
      <div data-a="r-again" className="mt-auto flex items-center gap-2 rounded-xl bg-stone-50 p-2.5 text-4xs font-bold"><PenLine className="size-4 text-[var(--pa)]" /> Need more help? Ask again</div>
    </div>,
  ],
  direct: ({ tl, $, at, rise, tap, show, pop, burst }) => {
    rise("r-field", at(0, 0.15));
    tl.fromTo($("r-tick"), { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, stagger: 0.3, ease: "back.out(2)" }, at(0, 0.9));
    tap("r-tap-id", at(0, 1.5));
    tl.fromTo($("r-id"), { opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1, duration: 0.5 }, at(0, 2));
    tl.fromTo($("r-bar"), { scaleX: 0.15 }, { scaleX: 1, duration: 1.4, ease: "power2.inOut" }, at(0, 1.2));
    tap("r-tap-save", at(0, 3.2));

    tl.fromTo($("r-type"), { opacity: 0 }, { opacity: 1, duration: 0.01, stagger: 0.06 }, at(1, 0.35));
    tap("r-tap-qty", at(1, 1.15));
    show("r-qty", at(1, 1.45));
    tl.fromTo($("r-why"), { opacity: 0 }, { opacity: 1, duration: 0.2, stagger: 0.11 }, at(1, 1.7));
    tap("r-tap-send", at(1, 2.8));
    tl.fromTo($("r-sent"), { y: -28, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6 }, at(1, 3.3));

    tl.fromTo($("r-check"), { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, stagger: 0.55, ease: "back.out(2)" }, at(2, 0.6));
    tl.fromTo($("r-approved"), { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8 }, at(2, 2.3));
    pop("r-approved-tick", at(2, 2.5));
    burst("burst-ok", at(2, 2.7));

    tl.fromTo($("r-ping"), { y: -30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: "back.out(1.5)" }, at(3, 0.2));
    rise("r-offer", at(3, 0.4));
    tap("r-tap-yes", at(3, 2.1));
    tl.fromTo($("r-yes"), { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.6 }, at(3, 2.65));
    pop("r-yes-tick", at(3, 2.8));
    burst("burst-yes", at(3, 2.9));

    tl.fromTo($("r-digit"), { opacity: 0, y: 10, scale: 1.4 }, { opacity: 1, y: 0, scale: 1, duration: 0.3, stagger: 0.17 }, at(4, 0.6));
    tap("r-tap-got", at(4, 2));
    tl.fromTo($("r-ok"), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.4 }, at(4, 2.6));

    pop("r-done", at(5, 0.2));
    burst("burst-got", at(5, 0.4));
    rise("r-line", at(5, 0.5));
    tl.fromTo($("r-star"), { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, stagger: 0.13, ease: "back.out(2.2)" }, at(5, 0.9));
    tl.fromTo($("r-note"), { opacity: 0 }, { opacity: 1, duration: 0.2, stagger: 0.12 }, at(5, 1.7));
    tap("r-tap-thanks", at(5, 2.8));
    rise("r-again", at(5, 3.3));
  },
};
