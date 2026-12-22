import { GiftList } from "@/features/monthly-pledge/PledgeTrail";

export const metadata = { title: "My monthly giving | CauseKind" };

/** "My monthly giving" for a signed-in donor. Guests use the link in their email instead. */
export default function MyMonthlyGiving() {
  return <GiftList />;
}
