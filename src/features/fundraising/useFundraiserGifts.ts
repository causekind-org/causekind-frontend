import { useEffect, useState } from "react";
import { fundraisers, sahasCampaigns } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import { acceptsGift, type GiftCard } from "./GiftPicker";
import { guestTokenFor } from "./guestDonation";

export function useFundraiserGifts() {
  const [causes, setCauses] = useState<GiftCard[]>([]);
  const [extras, setExtras] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!FEATURES.fundraising || !FEATURES.sahas) return;
    let active = true;
    sahasCampaigns.live().then(cards => {
      if (active) setCauses(cards.filter(acceptsGift));
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const additional = causes.filter(card => extras[card.slug] !== undefined)
    .map(card => ({ card, amount: Number(extras[card.slug]) }));
  return { causes, extras, setExtras, additional };
}

/** A payment to confirm; `group` lists every donation paid with it in one combined checkout. */
export type PaymentRef = { id: number; token?: string; group?: PaymentRef[] };

export function useGiftConfirmation() {
  const [paid, setPaid] = useState<PaymentRef[]>([]);
  const [checking, setChecking] = useState<PaymentRef | null>(null);
  const [delayed, setDelayed] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!checking || delayed) return;
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    async function check(payment: PaymentRef, attempt: number) {
      try {
        const result = payment.token
          ? await sahasCampaigns.donationStatus(payment.id, payment.token)
          : await fundraisers.checkDonation(payment.id, guestTokenFor(payment.id));
        if (!active) return;
        if (result.status === "COMPLETED") {
          // One combined payment completes every donation in it at once.
          setPaid(previous => [...previous, ...(payment.group ?? [payment])]);
          setChecking(null);
          return;
        }
        if (result.status === "FAILED") {
          setFailed(true);
          setChecking(null);
          return;
        }
      } catch {
        // An unavailable status is still pending. Never start another charge on a timeout.
      }
      if (!active) return;
      if (attempt >= 20) setDelayed(true);
      else timeout = setTimeout(() => check(payment, attempt + 1), 3000);
    }
    void check(checking, 1);
    return () => { active = false; clearTimeout(timeout); };
  }, [checking, delayed]);

  return { paid, checking, setChecking, delayed, retry: () => setDelayed(false), failed, setFailed };
}
