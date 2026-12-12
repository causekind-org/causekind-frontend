"use client";

import { notFound, useParams } from "next/navigation";
import { FEATURES } from "@/lib/features";
import { SahasDonateForm } from "@/features/sahas/SahasDonateForm";
import { isSecretSanta } from "@/features/sahas/secretSanta";

/** /sahas/[slug]/donate — the donate form on its own page, for direct links. */
export default function SahasDonatePage() {
  if (!FEATURES.sahas) notFound();
  return <SahasDonate />;
}

function SahasDonate() {
  const { slug } = useParams<{ slug: string }>();
  const form = <SahasDonateForm slug={slug} />;
  return isSecretSanta(slug) ? <div className="ck-santa">{form}</div> : form;
}
