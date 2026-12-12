import type { Metadata } from "next";
import type { ReactNode } from "react";

// The offer form is a signed-in step (kept out of search by its X-Robots-Tag
// header), but crawlers still read its head: give it its own title and a real
// description instead of the site-wide default.
export const metadata: Metadata = {
  title: "Offer an Item to a Verified Request",
  description: "Offer an item you own or will buy to a verified request near you. You and the receiver agree the handover in the app.",
  robots: { index: false, follow: false },
};

export default function OfferLayout({ children }: { children: ReactNode }) {
  return children;
}
