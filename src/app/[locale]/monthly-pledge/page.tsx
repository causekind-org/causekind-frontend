import { PledgeLanding } from "@/features/monthly-pledge/PledgeLanding";

export const metadata = {
  title: "Monthly pledge | CauseKind",
  description: "Give a small amount every month to a cause you care about. Secure autopay, pause or stop any time.",
};

/** /monthly-pledge — photo hero with the pledge panel, live mission cards, steps, the trail band. Footer comes from the layout. */
export default function MonthlyPledgePage() {
  return <PledgeLanding />;
}
