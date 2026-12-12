import type { Metadata } from "next";
import { NgoLandingView } from "@/components/ngo-landing/NgoLandingView";

export const metadata: Metadata = {
  // The page is for NGOs joining CauseKind, so the title speaks to them.
  title: "For NGOs: Get Verified and Reach Donors",
  description:
    "Register your NGO on CauseKind, get a verified badge and post drives for the items you need. Donors near you offer them, with proof of every handover.",
  alternates: { canonical: "/ngo" },
};

export default function NgoLandingPage() {
  return <NgoLandingView />;
}
