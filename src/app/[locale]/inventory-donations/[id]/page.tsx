"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "@/components/AppLink";
import { getInventoryDonation, invalidateRequestCache, type InventoryDonation } from "@/lib/api";
import { loginUrlFor } from "@/lib/safeRedirect";
import { useAuth } from "@/hooks/useAuth";
import { useEntityUpdates } from "@/hooks/useEntityUpdates";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UiText, useUiText } from "@/components/UiText";
import { InventoryDonationDetail } from "@/features/inventory-match/InventoryDonationDetail";

/** The donor's page for one listing given to the CauseKind centre; the id is the listing's. */
export default function InventoryDonationPage() {
  const ui = useUiText();
  const router = useRouter();
  const id = Number(useParams().id);
  const { user, isLoading, isRestoring } = useAuth();
  const [donation, setDonation] = useState<InventoryDonation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const email = user?.email;
  // An older answer that arrives late must not replace a newer one.
  const latest = useRef(0);

  const load = useCallback(() => {
    const turn = ++latest.current;
    invalidateRequestCache();
    getInventoryDonation(id)
      .then((d) => { if (turn === latest.current) { setDonation(d); setError(null); } })
      .catch((e) => { if (turn === latest.current) setError(e instanceof Error ? e.message : ""); });
  }, [id]);

  useEffect(() => {
    if (isLoading || isRestoring) return;
    if (!email) { router.replace(loginUrlFor(`/inventory-donations/${id}`)); return; }
    load();
  }, [email, isLoading, isRestoring, id, load, router]);

  useEntityUpdates(["INVENTORY_MATCH", "LISTING"], load);

  // A phone drops the live connection in the background, so check again when the person comes back.
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible" && email) load(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [email, load]);

  return (
    <main className="role-scope-donor min-h-screen bg-[#faf8f5] px-4 pb-[calc(var(--ck-bottom-chrome)+2rem)] pt-5 sm:pt-8 dark:bg-zinc-950">
      <div className="mx-auto max-w-2xl">
        <Link href="/dashboard" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--ck-role-accent)] hover:underline">
          <ArrowLeft className="size-4" aria-hidden /><UiText>Back to dashboard</UiText>
        </Link>
        {donation ? (
          <InventoryDonationDetail donation={donation} onStale={load}
            onChange={(d) => { latest.current += 1; setDonation(d); }} />
        ) : error !== null ? (
          <section role="alert" className="rounded-2xl border border-stone-200 bg-white p-6 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <h1 className="text-base font-bold text-stone-900 dark:text-stone-100"><UiText>We could not open this item</UiText></h1>
            {error && <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{error}</p>}
            <Button variant="outline" className="mt-4 min-h-11 rounded-xl px-5" onClick={() => { setError(null); load(); }}><UiText>Try again</UiText></Button>
          </section>
        ) : (
          <div className="space-y-4" aria-busy="true" aria-label={ui("Loading")}>
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-52 w-full rounded-2xl" />
          </div>
        )}
      </div>
    </main>
  );
}
