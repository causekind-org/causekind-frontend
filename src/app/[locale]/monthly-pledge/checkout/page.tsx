import { redirect } from "next/navigation";
import { causeBySlug, checkoutHref, parseAmount } from "@/features/monthly-pledge/causes";

type Props = { searchParams?: Promise<{ cause?: string; amount?: string }> };

/** /monthly-pledge/checkout?cause=…&amount=… now lives on the mission page; old links land there. */
export default async function MonthlyPledgeCheckoutPage({ searchParams }: Props) {
  const q = (await searchParams) ?? {};
  const cause = causeBySlug(q.cause ?? null);
  redirect(cause ? checkoutHref(cause.slug, parseAmount(q.amount ?? null)) : "/monthly-pledge");
}
