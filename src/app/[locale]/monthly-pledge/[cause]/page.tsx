import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CAUSES, type CauseSlug } from "@/features/monthly-pledge/causes";
import { MissionPage } from "@/features/monthly-pledge/MissionPage";

type Props = { params: Promise<{ cause: string }> };

export async function generateMetadata({ params }: Props) {
  const { cause } = await params;
  const c = CAUSES.find((x) => x.slug === cause);
  return c ? { title: `${c.title} | Monthly pledge`, description: `Give monthly to ${c.title} and follow the campaign's updates.` } : {};
}

/** /monthly-pledge/[cause] — one mission: the live campaign behind a cause, with the pledge panel. */
export default async function MissionRoute({ params }: Props) {
  const { cause } = await params;
  if (!CAUSES.some((c) => c.slug === cause)) notFound();
  return <Suspense fallback={null}><MissionPage slug={cause as CauseSlug} /></Suspense>;
}
