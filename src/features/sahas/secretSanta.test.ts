import { describe, expect, it } from "vitest";
import type { SahasPageContent } from "@/lib/api";
import { isSecretSanta } from "./secretSanta";
import { santaLetters, santaShopGifts, withAmount } from "./secretSantaLetters";

describe("Secret Santa campaign theme", () => {
  it("applies only to secret-santa page addresses", () => {
    expect(isSecretSanta("secret-santa")).toBe(true);
    expect(isSecretSanta("secret-santa-2027")).toBe(true);
    expect(isSecretSanta("feed-stray-animals")).toBe(false);
  });
});

describe("Secret Santa letters", () => {
  const video = (caption: string | null) => ({ file: "f", url: "/v.mp4", caption, altText: null });
  const read = (...captions: (string | null)[]) =>
    santaLetters({ videos: captions.map(video), tiers: [{ amount: "₹700", text: "a bat and ball or a pair of shoes" }] } as unknown as SahasPageContent);

  it("reads the gift and the line about the child from the caption", () => {
    expect(read("a bat and ball | Came in a cricket vest.")[0]).toMatchObject({ gift: "bat", wish: "a bat and ball", note: "Came in a cricket vest.", price: "₹700" });
  });

  it("recognises a gift in a plain caption, and never invents one", () => {
    expect(read("She asked Santa for a water bottle")[0]).toMatchObject({ gift: "bottle", wish: "a water bottle", note: null, price: "Any ₹" });
    expect(read("His wish for Santa", null).map((l) => l.wish)).toEqual(["a Christmas gift", "a Christmas gift"]);
  });
});

describe("Secret Santa gift shop", () => {
  it("carries a gift's amount to the donate page", () => {
    expect(withAmount("/d", "₹1,200")).toBe("/d?amount=1200");
    expect(withAmount("/d", "Any ₹")).toBe("/d");
  });

  it("splits a shared amount into its gifts and drops emoji", () => {
    const page = { tiers: [{ amount: "₹250", text: "a water bottle 🚰" }, { amount: "₹700", text: "a bat and ball or a pair of shoes 🏏 👟" }, { amount: "₹900", text: "warm clothes" }] } as unknown as SahasPageContent;
    expect(santaShopGifts(page)).toEqual([
      { gift: "bottle", label: "a water bottle", amount: "₹250" },
      { gift: "bat", label: "a bat and ball", amount: "₹700" },
      { gift: "shoes", label: "a pair of shoes", amount: "₹700" },
      { gift: "gift", label: "warm clothes", amount: "₹900" },
    ]);
  });
});
