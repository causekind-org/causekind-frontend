import { Suspense } from "react";
import { PledgeCheckout } from "@/features/monthly-pledge/PledgeCheckout";
import s from "@/features/monthly-pledge/pledge.module.css";

export const metadata = { title: "Your monthly pledge | CauseKind", robots: { index: false } };

/** /monthly-pledge/checkout?cause=…&amount=… — details, consent and Razorpay autopay. */
export default function MonthlyPledgeCheckoutPage() {
  return (
    <div className={`${s.page} ${s.secure}`}>
      <Suspense fallback={null}><PledgeCheckout /></Suspense>
    </div>
  );
}
