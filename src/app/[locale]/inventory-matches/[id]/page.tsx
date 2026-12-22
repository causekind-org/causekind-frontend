"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "@/components/AppLink";
import { getInventoryMatch, getProfile, invalidateRequestCache, type InventoryMatch } from "@/lib/api";
import { loginUrlFor } from "@/lib/safeRedirect";
import { useAuth } from "@/hooks/useAuth";
import { useEntityUpdates } from "@/hooks/useEntityUpdates";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UiText, useUiText } from "@/components/UiText";
import { InventoryMatchDetail } from "@/features/inventory-match/InventoryMatchDetail";

export default function InventoryMatchPage() {
  const ui = useUiText();
  const router = useRouter();
  const id = Number(useParams().id);
  const { user, isLoading, isRestoring } = useAuth();
  const [match, setMatch] = useState<InventoryMatch | null>(null);
  const [contact, setContact] = useState<{ name: string; phone: string; city: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const email = user?.email;
  // An older answer that arrives late must not replace a newer one.
  const latest = useRef(0);

  const load = useCallback(() => {
    const turn = ++latest.current;
    invalidateRequestCache();
    getInventoryMatch(id)
      .then((m) => { if (turn === latest.current) { setMatch(m); setError(null); } })
      .catch((e) => { if (turn === latest.current) setError(e instanceof Error ? e.message : ""); });
  }, [id]);

  useEffect(() => {
    if (isLoading || isRestoring) return;
    if (!email) { router.replace(loginUrlFor(`/inventory-matches/${id}`)); return; }
    load();
    getProfile()
      .then((p) => setContact({ name: p.fullName ?? "", phone: p.phone ?? "", city: p.city ?? "" }))
      .catch(() => setContact({ name: "", phone: "", city: "" }));
  }, [email, isLoading, isRestoring, id, load, router]);

  useEntityUpdates(["INVENTORY_MATCH"], (_latest, batch) => {
    if (batch.some((d) => d.entityId === id)) load();
  });

  // A phone drops the live connection in the background, so check again when the person comes back.
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible" && email) load(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [email, load]);

  const ready = match && contact;
  return (
    <main className="min-h-screen bg-[#eef3f9] px-4 pb-[calc(var(--ck-bottom-chrome)+2rem)] pt-5 sm:pt-8 dark:bg-zinc-950">
      <div className="mx-auto max-w-2xl">
        <Link href="/dashboard#matches" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[#1e3a60] hover:underline dark:text-blue-200">
          <ArrowLeft className="size-4" aria-hidden /><UiText>Back to dashboard</UiText>
        </Link>
        {ready ? (
          <InventoryMatchDetail match={match} contact={contact} onStale={load}
            onChange={(m) => { latest.current += 1; setMatch(m); }} />
        ) : error !== null ? (
          <section role="alert" className="rounded-2xl border border-stone-200 bg-white p-6 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <h1 className="text-base font-bold text-stone-900 dark:text-stone-100"><UiText>We could not open this match</UiText></h1>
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
