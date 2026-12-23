import { Suspense } from "react";
import { PledgeCheckout } from "@/features/monthly-pledge/PledgeCheckout";
import s from "@/features/monthly-pledge/pledge.module.css";
import m from "@/features/monthly-pledge/mp.module.css";
import p from "@/features/monthly-pledge/pledgeSite.module.css";

export const metadata = { title: "Your monthly pledge", robots: { index: false } };

/** /monthly-pledge/checkout?cause=…&amount=… — details, consent and Razorpay autopay. */
export default function MonthlyPledgeCheckoutPage() {
  return (
    <div className={`${m.root} ${p.page} ${s.page} ${s.secure}`}>
      <Suspense fallback={null}><PledgeCheckout /></Suspense>
    </div>
  );
}
