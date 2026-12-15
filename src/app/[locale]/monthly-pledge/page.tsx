import { PledgeHero } from "@/features/monthly-pledge/PledgeHero";
import { ImpactLine, MonthlyMissions, WhyMonthly } from "@/features/monthly-pledge/PledgeSections";
import s from "@/features/monthly-pledge/pledge.module.css";

export const metadata = {
  title: "Monthly pledge | CauseKind",
  description: "Give a small amount every month to a cause you care about. Secure autopay, pause or stop any time.",
};

/** /monthly-pledge — hero form, why monthly, causes, a closing line. The site footer comes from the layout. */
export default function MonthlyPledgePage() {
  return (
    <div className={s.page}>
      <PledgeHero />
      <WhyMonthly />
      <MonthlyMissions />
      <ImpactLine />
    </div>
  );
}
