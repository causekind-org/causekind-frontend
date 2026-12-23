"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ApiError, monthlyGifts, type MonthlyGiftView } from "@/lib/api";
import { MonthlyGiftCard } from "@/features/monthly/MonthlyGiftCard";
import { UiText } from "@/components/UiText";

/** A guest's private manage page, opened from the emailed link (?t=token). */
function GuestGift() {
  const { id } = useParams<{ id: string }>();
  const token = useSearchParams().get("t");
  const [gift, setGift] = useState<MonthlyGiftView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) { setError("This link is not complete. Please open the link from your email again."); return; }
    monthlyGifts.view(Number(id), token).then(setGift)
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? "We could not find this monthly gift. Please open the link from your email again." : "Something went wrong. Please try again."));
  }, [id, token]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="mb-8 text-3xl font-bold"><UiText>Your monthly gift</UiText></h1>
      {error ? <p role="alert"><UiText>{error}</UiText></p>
        : gift ? <MonthlyGiftCard gift={gift} token={token} onChange={setGift} />
        : <p><UiText>Loading…</UiText></p>}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={null}><GuestGift /></Suspense>;
}
