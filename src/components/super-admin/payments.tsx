"use client";

/** Shared by the Donations and Money pages: labels, the ad column and the full-detail card for one payment. */

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { superAdminMoney, type SaMoneyKind, type SaMoneyRow, type SaPaymentDetail } from "@/lib/api";
import { serverDate } from "@/lib/serverTime";
import type { SaTheme } from "@/components/super-admin/saTheme";
import { ErrorLine, Pill, Spinner, errorText, inr } from "./fundraisers/shared";

export const KINDS: Record<SaMoneyKind, string> = {
  FUNDRAISER: "Fundraiser",
  MONTHLY_PLEDGE: "Monthly pledge",
  SAHAS: "CauseKind campaign",
  TRUST: "Sahas Trust donation",
  QR: "Scan QR (video)",
  CAMPAIGN: "Other campaign",
  SUPPORT_ONLY: "Platform support only",
};

const PLATFORMS: Record<string, string> = {
  meta: "Meta", fb: "Facebook", facebook: "Facebook", ig: "Instagram", instagram: "Instagram",
  google: "Google", youtube: "YouTube", whatsapp: "WhatsApp", linkedin: "LinkedIn",
};

/** The platform a donation came from, by its utm_source; null when the link carried none. */
export const platformOf = (r: SaMoneyRow) => {
  const source = r.adSource?.trim();
  return source ? PLATFORMS[source.toLowerCase()] ?? source : null;
};

export const NO_AD = "No ad tag";

export function AdCell({ row, t }: { row: SaMoneyRow; t: SaTheme }) {
  const platform = platformOf(row);
  const ad = [row.adCampaign, row.adContent].filter(Boolean).join(" / ");
  if (!platform && !ad) return <span className={t.muted}>{NO_AD}</span>;
  return (
    <>
      <div className="font-semibold">{platform ?? "Unknown platform"}</div>
      {ad && <div className={`break-all ${t.muted}`}>{ad}</div>}
    </>
  );
}

export const when = (iso: string | null | undefined) =>
  iso ? serverDate(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

/** The viewer's calendar day (yyyy-mm-dd), to compare with a date input. */
export const dayOf = (iso: string | null) => (iso ? serverDate(iso).toLocaleDateString("en-CA") : "");

/** A checkout younger than this may still be on the payment screen. */
const PAYING_MS = 20 * 60 * 1000;

export function paymentState(r: SaMoneyRow, now = Date.now()) {
  if (r.status === "COMPLETED") return { label: "Paid", tone: "ok" as const, stage: "Payment received" };
  if (r.status === "FAILED") return { label: "Failed", tone: "danger" as const, stage: "The payment failed" };
  const stage = r.at && now - serverDate(r.at).getTime() < PAYING_MS ? "May still be paying"
    : r.checkoutStartedAt ? "Opened payment, did not pay" : "Started, did not pay";
  return { label: "Not completed", tone: "warn" as const, stage };
}

export const donorType = (r: SaMoneyRow) => (r.donorMode === "GUEST" ? "Guest" : "Logged in");

/** Opens the card from anywhere on a row; the button inside is the keyboard route. */
export function DonorCell({ row, t, onOpen }: { row: SaMoneyRow; t: SaTheme; onOpen: () => void }) {
  return (
    <>
      <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(); }} className="text-left font-semibold hover:underline">
        {row.donorName ?? "—"}
      </button>
      <div className={`tabular-nums ${t.muted}`}>{row.donorPhone ?? "No phone"}</div>
    </>
  );
}

function Section({ title, t, children }: { title: string; t: SaTheme; children: ReactNode }) {
  return (
    <section>
      <h3 className={`mb-1 text-xs font-bold uppercase tracking-wider ${t.muted}`}>{title}</h3>
      <dl>{children}</dl>
    </section>
  );
}

function Item({ label, t, children }: { label: string; t: SaTheme; children: ReactNode }) {
  return (
    <div className={`flex justify-between gap-4 border-b py-1.5 last:border-0 ${t.cardFlat}`}>
      <dt className={`shrink-0 text-[13px] ${t.muted}`}>{label}</dt>
      <dd className={`min-w-0 break-words text-right text-[13px] font-semibold ${t.text}`}>{children || "—"}</dd>
    </div>
  );
}

export function PaymentDetailCard({
  row, t, onClose, onOpenProfile,
}: {
  row: SaMoneyRow;
  t: SaTheme;
  onClose: () => void;
  onOpenProfile?: (userId: number) => void;
}) {
  const [detail, setDetail] = useState<SaPaymentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    superAdminMoney.detail(row.id).then(setDetail).catch((e) => setError(errorText(e, "We couldn't load this payment.")));
  }, [row.id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const state = paymentState(row);
  const donorId = row.donorId ?? null;
  const method = detail?.paymentMethod;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4">
      <div className={`absolute inset-0 ${t.overlay}`} aria-hidden="true" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="sa-payment-title"
        className={`relative flex max-h-[90dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-[20px] border shadow-2xl ${t.surface}`}>
        <div className={`flex shrink-0 items-start justify-between gap-4 border-b px-5 py-3 ${t.cardFlat}`}>
          <div className="min-w-0">
            <h2 id="sa-payment-title" className={`truncate text-base font-extrabold ${t.heading}`}>{row.donorName ?? "—"}</h2>
            <p className={`mt-1 flex flex-wrap items-center gap-2 text-xs ${t.muted}`}>
              <b className={t.heading}>{inr(row.paid)}</b>
              <Pill tone={state.tone}>{state.label}</Pill>
              {row.anonymous && <Pill tone="muted">Anonymous</Pill>}
              <span>{state.stage}</span>
            </p>
          </div>
          <button type="button" autoFocus onClick={onClose} aria-label="Close" className={`rounded-lg p-1 ${t.muted}`}><X className="h-5 w-5" /></button>
        </div>

        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 py-2">
          <Section title="Donor" t={t}>
            <Item label="Name" t={t}>{row.donorName}</Item>
            <Item label="Email" t={t}>{row.donorEmail && <a className="hover:underline" href={`mailto:${row.donorEmail}`}>{row.donorEmail}</a>}</Item>
            <Item label="Phone" t={t}>{row.donorPhone && <a className="hover:underline" href={`tel:${row.donorPhone}`}>{row.donorPhone}</a>}</Item>
            <Item label="Donated as" t={t}>{donorType(row)}</Item>
            <Item label="Name shown publicly" t={t}>{row.anonymous ? "No, anonymous" : "Yes"}</Item>
          </Section>

          <Section title="Donation" t={t}>
            <Item label="Towards" t={t}>{row.towards}</Item>
            <Item label="Type" t={t}>{KINDS[row.kind]}</Item>
            <Item label="For the cause" t={t}>{inr(row.cause)}</Item>
            <Item label="Platform fee" t={t}>{inr(row.platformFee)}</Item>
            <Item label="Platform support" t={t}>{inr(row.platformSupport)}</Item>
            <Item label={row.status === "COMPLETED" ? "Total paid" : "Total (not paid)"} t={t}>{inr(row.paid)}</Item>
          </Section>

          <Section title="Came from" t={t}>
            <Item label="Platform" t={t}>{platformOf(row) ?? NO_AD}</Item>
            <Item label="Medium" t={t}>{row.adMedium}</Item>
            <Item label="Ad campaign" t={t}>{row.adCampaign}</Item>
            <Item label="Ad" t={t}>{row.adContent}</Item>
          </Section>

          {error ? <ErrorLine message={error} onRetry={load} /> : !detail ? <Spinner t={t} /> : (
            <>
              <Section title="Payment progress" t={t}>
                <Item label="Started" t={t}>{when(row.at)}</Item>
                <Item label="Payment screen opened" t={t}>{row.checkoutStartedAt ? when(row.checkoutStartedAt) : "Not recorded"}</Item>
                {row.status === "COMPLETED" && <Item label="Payment captured" t={t}>{detail.capturedAt ? when(detail.capturedAt) : "Time not recorded"}</Item>}
                <Item label="Last update" t={t}>{when(detail.updatedAt)}</Item>
                <Item label="Method" t={t}>{method}</Item>
                <Item label="Payment ID" t={t}>{row.paymentId}</Item>
                <Item label="Order ID" t={t}>{detail.orderId}</Item>
                <Item label="Bank reference" t={t}>{detail.bankReference}</Item>
              </Section>

              <Section title="PAN, address and 80G" t={t}>
                <Item label="Wants 80G receipt" t={t}>{row.wants80g ? "Yes" : "No"}</Item>
                <Item label="PAN number" t={t}>{detail.panNumber ? <span className="font-mono">{detail.panNumber}</span> : "Not given"}</Item>
                <Item label="PAN card file" t={t}>
                  {detail.panPhotoUrl ? <a href={detail.panPhotoUrl} target="_blank" rel="noreferrer" className="underline">Open photo or PDF</a> : "Not uploaded"}
                </Item>
                {detail.panScreenStatus && <Item label="PAN check" t={t}>{detail.panScreenStatus}</Item>}
                {detail.panReviewDecision && <Item label="Admin decision" t={t}>{detail.panReviewDecision}</Item>}
                <Item label="Address" t={t}>{detail.address ?? "Not given"}</Item>
              </Section>

              <Section title="Receipt and certificate" t={t}>
                <Item label="Status" t={t}>{detail.documentsStatus}</Item>
                <Item label="Receipt number" t={t}>{detail.receiptNumber}</Item>
                <Item label="Certificate number" t={t}>{detail.certificateNumber}</Item>
                <Item label="Emailed" t={t}>{detail.receiptSentAt ? `${when(detail.receiptSentAt)}${detail.receiptEmail ? ` to ${detail.receiptEmail}` : ""}` : "Not sent"}</Item>
              </Section>
            </>
          )}
        </div>

        {donorId != null && onOpenProfile && (
          <div className={`shrink-0 border-t px-5 py-3.5 ${t.cardFlat}`}>
            <button type="button" onClick={() => onOpenProfile(donorId)} className={`min-h-9 w-full rounded-lg border px-3 text-[13px] font-semibold ${t.btnAccent}`}>
              Open full profile
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
