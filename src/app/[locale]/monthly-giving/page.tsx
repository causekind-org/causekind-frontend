"use client";

import { useEffect, useState } from "react";
import Link from "@/components/AppLink";
import { useAuth } from "@/hooks/useAuth";
import { monthlyGifts, type MonthlyGiftView } from "@/lib/api";
import { loginUrlFor } from "@/lib/safeRedirect";
import { MonthlyGiftCard } from "@/features/monthly/MonthlyGiftCard";
import { UiText } from "@/components/UiText";

/** "My monthly giving" for a signed-in donor. Guests use the link in their email instead. */
export default function MyMonthlyGiving() {
  const { user, isLoading: loading } = useAuth();
  const [gifts, setGifts] = useState<MonthlyGiftView[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (user) monthlyGifts.mine().then(setGifts).catch(() => setError(true));
  }, [user]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="mb-2 text-3xl font-bold"><UiText>My monthly giving</UiText></h1>
      <p className="mb-8 text-[color:var(--ck-muted,#6b5d52)]"><UiText>See, pause or stop the gifts you give every month.</UiText></p>
      {loading ? null : !user ? (
        <p><UiText>Please</UiText> <Link href={loginUrlFor("/monthly-giving")} className="font-semibold underline"><UiText>sign in</UiText></Link>. <UiText>Gave as a guest? Use the link in your email.</UiText></p>
      ) : error ? <p role="alert"><UiText>Something went wrong. Please try again.</UiText></p>
        : !gifts ? <p><UiText>Loading…</UiText></p>
        : gifts.length === 0 ? <p><UiText>You have no monthly gifts yet.</UiText> <Link href="/" className="font-semibold underline"><UiText>Start one</UiText></Link></p>
        : <div className="flex flex-col gap-6">{gifts.map((g) => <MonthlyGiftCard key={g.id} gift={g} onChange={(n) => setGifts(gifts.map((x) => (x.id === n.id ? n : x)))} />)}</div>}
    </div>
  );
}
