import type { SahasPageContent } from "@/lib/api";
import type { Gift } from "./secretSantaLettersArt";

/**
 * Reads the letters from the campaign's own videos, so the admin still owns every word. A video's caption is
 * "gift | a line about the child", e.g. "a bat and ball | Came wearing a vest that says “Play the Game”."
 * A plain caption works too: a gift named in it is recognised. A third part is the child's own words, shown in
 * quotes: "a bat and ball | Came wearing a vest… | Mujhe bat-ball chahiye".
 */
export type SantaLetter = { url: string; alt: string; gift: Gift; wish: string; note: string | null; said: string | null; price: string };

const KINDS: [Gift, RegExp, string][] = [
  ["bottle", /\bbottles?\b/i, "a water bottle"],
  ["bag", /\b(school ?)?bags?\b/i, "a school bag"],
  ["shoes", /\bshoes?\b/i, "a pair of shoes"],
  ["badminton", /\bbadminton\b/i, "a badminton set"],
  ["bat", /\bbat\b/i, "a bat and ball"],
  ["table", /\btable\b/i, "a study table"],
];

export function santaLetters(page: SahasPageContent | null | undefined): SantaLetter[] {
  return (page?.videos ?? []).flatMap((v) => {
    if (!v.url) return [];
    const [first, ...rest] = (v.caption ?? "").split("|").map((s) => s.trim());
    const kind = KINDS.find(([, words]) => words.test(first));
    const tier = kind && (page?.tiers ?? []).find((t) => kind[1].test(t.text ?? ""));
    return [{
      url: v.url,
      alt: v.altText ?? "",
      gift: kind?.[0] ?? "gift" as Gift,
      wish: rest.length && first ? first : kind?.[2] ?? "a Christmas gift",
      note: rest[0] || null,
      said: rest.slice(1).join(" | ").replace(/^["“”']+|["“”']+$/g, "").trim() || null,
      price: tier?.amount?.trim() || "Any ₹",
    }];
  });
}

export type SantaShopGift = { gift: Gift; label: string; amount: string };

/** The admin's amounts list as gifts on a shelf: "a bat and ball or a pair of shoes" becomes two, and emoji are dropped. */
export function santaShopGifts(page: SahasPageContent | null | undefined): SantaShopGift[] {
  return (page?.tiers ?? []).flatMap((t) => {
    const amount = t.amount?.trim();
    if (!amount) return [];
    const text = (t.text ?? "").replace(/\p{Extended_Pictographic}|\uFE0F/gu, "").trim();
    const parts = text.split(/\s+or\s+/i);
    const kinds = parts.map((x) => KINDS.find(([, words]) => words.test(x))?.[0]);
    return kinds.every(Boolean)
      ? parts.map((x, i) => ({ gift: kinds[i] as Gift, label: x.replace(/[,\s]+$/, ""), amount }))
      : [{ gift: kinds.find(Boolean) ?? "gift" as Gift, label: text, amount }];
  });
}

/** The donate page with this gift's amount already filled in; a price without rupees leaves it to the donor. */
export function withAmount(donateHref: string, price: string): string {
  const amount = Number(price.replace(/\D/g, ""));
  return amount > 0 ? `${donateHref}?amount=${amount}` : donateHref;
}
