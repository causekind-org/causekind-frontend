import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getNgoDrives, getPublicItemRequests } from "@/lib/api";
import { SahasIntroCard } from "@/features/sahas/SahasIntroCard";
import { UiText } from "@/components/UiText";
import Link from "next/link";
import { Fragment } from "react";
import { CITY_PAGES } from "@/lib/cityPages";
import RequestsClient from "./RequestsClient";

// Server wrapper so this route can carry its own metadata — a "use client"
// module cannot export it, which previously left this page inheriting the root
// layout's site-wide title and description. The canonical is relative and
// resolves against metadataBase in src/app/layout.tsx, pinning it to the www
// host that the apex domain redirects to.
type LocaleParams = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  setRequestLocale((await params).locale);
  const mt = await getTranslations("requestsArea");
  return {
    title: mt("metaListTitle"),
    description: mt("metaListDescription"),
    alternates: { canonical: "/requests" },
  };
}

// Matches the homepage. The public board is @Cacheable on the backend and its
// projection carries no per-visitor data, so a shared 60s cache is safe here.
export const revalidate = 60;

/**
 * Fetch the public board on the server so a logged-out visitor gets needs in the
 * HTML.
 *
 * <p>This route used to render nothing but {@code <RequestsClient />}, which
 * meant the board's data request could not even be sent until React had
 * hydrated the whole 1200-line client module. Measured on a production build at
 * 390px, DOM-ready landed at 2.6s and the fetch left at 5.5s — most of the wait
 * a visitor arriving from the hero's "Explore needs near you" actually
 * experiences, and none of it spent on the data.
 *
 * <p>The fetch is unauthenticated by necessity, not by choice: there is no
 * session cookie on a server render, so the authenticated board would 401 here.
 * That is the same reason the homepage uses this endpoint — see the note in
 * src/app/page.tsx.
 *
 * <p>The whole open board is fetched (the same cached list the paged public
 * endpoint is cut from): guests browse it in the same directory donors use,
 * which searches, filters, sorts and pages on the client.
 *
 * <p>Failure is not fatal. A null seed puts the client back on exactly the
 * path it had before: mount, fetch, render. A dead backend must not blank a page
 * that also serves signed-in donors and donees.
 */
export default async function Page({ params }: LocaleParams) {
  setRequestLocale((await params).locale);
  const [initialPublicRequests, initialDrives] = await Promise.all([
    getPublicItemRequests().catch((error: unknown) => {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[requests] getPublicItemRequests failed; the client will retry:", error);
      }
      return null;
    }),
    // The board waits for the drives too, so they come with the page. Null (not an empty
    // list) on failure keeps the old behaviour: the browser fetches them and the board waits.
    getNgoDrives().catch(() => null),
  ]);

  return (
    <>
      <RequestsClient initialPublicRequests={initialPublicRequests} initialDrives={initialDrives} />
      {/* Server-rendered explainer (owner-approved text, 23 Nov 2026): the
          page was thin (207 words). Same background and width as the page. */}
      <div className="bg-[#f2ede7] dark:bg-zinc-950">
        <div className="mx-auto w-full max-w-7xl px-4 pt-4 pb-12 sm:px-10 lg:pb-16">
          <SahasIntroCard heading={{ id: "requests-how-heading", text: <UiText>How giving to a request works</UiText> }}>
            <p>
              <UiText>Every request here comes from a real person or a registered NGO, and our team checks it before anyone can see it. You see what is needed, how many, and the area, so you can give something that will really be used.</UiText>
            </p>
            <p>
              <UiText>Pick a request you can fully meet and offer your item. CauseKind shows you people and NGOs within about 10 km, so you give the item in person. No courier, no store room and no one in between. It is free for everyone.</UiText>
            </p>
            <p>
              <UiText>When both of you confirm the handover, you get a certificate that shows what you gave and where it went. Not sure what to give? Start with something you already own, and look by category:</UiText>
              {" "}<Link href="/requests/category/education" className="font-semibold text-[#b04a15] dark:text-orange-400 hover:underline"><UiText>Education</UiText></Link>
              {" · "}<Link href="/requests/category/clothing" className="font-semibold text-[#b04a15] dark:text-orange-400 hover:underline"><UiText>Clothing</UiText></Link>
              {" · "}<Link href="/requests/category/medical-aid" className="font-semibold text-[#b04a15] dark:text-orange-400 hover:underline"><UiText>Medical help</UiText></Link>
              {" · "}<Link href="/requests/category/household" className="font-semibold text-[#b04a15] dark:text-orange-400 hover:underline"><UiText>Household items</UiText></Link>
              {" · "}<Link href="/requests/category/electronics" className="font-semibold text-[#b04a15] dark:text-orange-400 hover:underline"><UiText>Electronics</UiText></Link>
              {" · "}<Link href="/requests/category/furniture" className="font-semibold text-[#b04a15] dark:text-orange-400 hover:underline"><UiText>Furniture</UiText></Link>
              {" · "}<Link href="/requests/category/relief" className="font-semibold text-[#b04a15] dark:text-orange-400 hover:underline"><UiText>Emergency help</UiText></Link>
            </p>
            <p>
              <UiText>Giving in a big city? See how it works in your city:</UiText>{" "}
              {CITY_PAGES.map((c, i) => (
                <Fragment key={c.slug}>
                  {i > 0 && " · "}
                  <Link href={`/requests/city/${c.slug}`} className="font-semibold text-[#b04a15] dark:text-orange-400 hover:underline">{c.name}</Link>
                </Fragment>
              ))}
            </p>
          </SahasIntroCard>
        </div>
      </div>
    </>
  );
}

