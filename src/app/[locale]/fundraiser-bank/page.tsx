import type { Metadata } from "next";
import { WhatsAppFundraiserBankPage } from "@/features/whatsapp-fundraiser-bank/WhatsAppFundraiserBankPage";

export const metadata: Metadata = {
  title: "Add bank details for your fundraiser",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Opened from the "Add bank details" button on WhatsApp. No login: the link's #token authorises it. */
export default function Page() {
  return <WhatsAppFundraiserBankPage />;
}
