import { Kalam, Mukta, Yatra_One } from "next/font/google";

const sign = Yatra_One({ weight: "400", subsets: ["latin", "devanagari"], variable: "--ckl-sign", display: "swap", preload: false });
const hand = Kalam({ weight: ["400", "700"], subsets: ["latin"], variable: "--ckl-hand", display: "swap", preload: false });
const body = Mukta({ weight: ["400", "600", "700"], subsets: ["latin"], variable: "--ckl-text", display: "swap", preload: false });

/** Sign lettering, handwriting and text faces for the Secret Santa sections, as --ckl-* variables. */
export const santaFonts = `${sign.variable} ${hand.variable} ${body.variable}`;
