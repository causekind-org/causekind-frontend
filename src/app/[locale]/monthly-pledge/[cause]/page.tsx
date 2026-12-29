import { Suspense, cache } from "react";
import { notFound, redirect } from "next/navigation";
import { monthlyMissions } from "@/lib/api";
import { causeBySlug } from "@/features/monthly-pledge/causes";
import { MissionPage } from "@/features/monthly-pledge/MissionPage";

type Props = { params: Promise<{ cause: string }> };

/** The mission's name; null when no admin has it live. Undefined when we could not ask, so the page itself says so. */
const nameOf = cache(async (slug: string): Promise<string | null | undefined> => {
  try { return (await monthlyMissions.list()).find((m) => m.slug === slug)?.name ?? null; } catch { return undefined; }
});

export async function generateMetadata({ params }: Props) {
  const name = await nameOf((await params).cause);
  return name ? { title: `${name} | Monthly pledge`, description: `Give monthly to ${name} and follow what your giving does.` } : {};
}

/** /monthly-pledge/[cause]: one mission, with the pledge form. */
export default async function MissionRoute({ params }: Props) {
  const { cause } = await params;
  if ((await nameOf(cause)) === null) {
    // One of the website's own causes that is not live: an old link lands on the ones that are.
    if (causeBySlug(cause)) redirect("/monthly-pledge");
    notFound();
  }
  return <Suspense fallback={null}><MissionPage slug={cause} /></Suspense>;
}
