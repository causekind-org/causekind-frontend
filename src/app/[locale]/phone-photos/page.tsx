import type { Metadata } from "next";
import { PhonePhotoPage } from "@/features/item-listing-wizard/phone/PhonePhotoPage";

export const metadata: Metadata = {
  title: "Add photos from your phone",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Opened by scanning the QR code on the listing wizard. No login: the link's token authorises it. */
export default function Page() {
  return <PhonePhotoPage />;
}
