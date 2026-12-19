"use client";

import { useCallback, useEffect, useState } from "react";
import { CampaignPhonePreview } from "./campaignPreview";
import { AdminSahasPageContent } from "./AdminSahasPageContent";
import {
  ApiError, sahasAdmin, type NgoDriveOfferResponse, type SahasAdminDetail, type SahasAdminLine, type SahasAdminRow,
  type SahasDonationRow, type SahasLineInput, type SahasOutcome, type SahasUpdate, type SahasUpsert,
} from "@/lib/api";
import { Dropdown } from "@/components/ui/glide-select";

/**
 * Admin screens for Sahas campaigns (Phase D2, 2026-11-03; design boards HF · Admin list,
 * editor + publish, operations). Rendered in the admin dashboard's right-hand panel.
 * Items only: money stays off until phase C3, and the server refuses to publish a campaign
 * that collects money. Every mutation sends the campaign's version; a 409 means reload.
 */
export function AdminSahasPanel() {
  const [openId, setOpenId] = useState<number | null>(null);
  return openId === null
    ? <CampaignList onOpen={setOpenId} />
    : <CampaignEditor id={openId} onBack={() => setOpenId(null)} />;
}

const box = "rounded-xl border border-stone-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900";
const field = "min-h-[42px] w-full rounded-lg border border-stone-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950";
const btn = "inline-flex min-h-[40px] items-center justify-center rounded-lg px-4 text-sm font-semibold disabled:opacity-50";
const primary = `${btn} bg-[#b04a15] text-white hover:bg-[#9a3f10]`;
const secondary = `${btn} border border-stone-300 bg-white text-stone-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-stone-100`;

function messageOf(e: unknown): string {
  if (e instanceof ApiError) return e.status === 409 ? `${e.message} Reload to see the latest.` : e.message;
  return "Something went wrong. Try again.";
}
const changed = () => window.dispatchEvent(new Event("ck:data-changed"));
const slugify = (t: string) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft", APPROVED: "Live", PAUSED: "Paused", COLLECTIONS_CLOSED: "Closed", CANCELLED: "Cancelled",
};
function StatusChip({ status, publishAt }: { status: string; publishAt?: string | null }) {
  const scheduled = status === "APPROVED" && publishAt && new Date(publishAt) > new Date();
  const label = scheduled ? "Scheduled" : STATUS_LABEL[status] ?? status;
  const tone = status === "APPROVED" && !scheduled ? "bg-emerald-50 text-emerald-800"
    : status === "PAUSED" ? "bg-amber-50 text-amber-900" : status === "DRAFT" ? "bg-slate-100 text-slate-700" : "bg-stone-100 text-stone-700";
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{label}</span>;
}

// ── List ──────────────────────────────────────────────────────────────────

function CampaignList({ onOpen }: { onOpen: (id: number) => void }) {
  const [rows, setRows] = useState<SahasAdminRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("ALL");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => { setError(null); sahasAdmin.list().then(setRows).catch((e) => setError(messageOf(e))); }, []);
  useEffect(load, [load]);

  const create = async () => {
    setCreating(true);
    try { const d = await sahasAdmin.create({ title: "Untitled campaign", collectsItems: false, collectsMoney: true }); changed(); onOpen(d.id); }
    catch (e) { setError(messageOf(e)); } finally { setCreating(false); }
  };

  // Quick pause / run from the list. Pausing needs no reason from the admin and shows nothing publicly:
  // a paused campaign is simply off the site and can't be used from a link until it is run again.
  // The server still wants the campaign's version and a stored reason, so a fixed internal one is sent.
  const [acting, setActing] = useState<number | null>(null);
  const toggle = async (r: SahasAdminRow) => {
    const pausing = r.status === "APPROVED";
    setActing(r.id); setError(null);
    try {
      const d = await sahasAdmin.get(r.id);
      await sahasAdmin.transition(r.id, pausing ? "pause" : "resume", d.version, pausing ? "Paused by admin" : null);
      changed(); load();
    } catch (e) { setError(messageOf(e)); } finally { setActing(null); }
  };

  const shown = (rows ?? []).filter((r) => (filter === "ALL" || r.status === filter)
    && (!q || `${r.title ?? ""} ${r.slug ?? ""}`.toLowerCase().includes(q.toLowerCase())))
    // Work first: drafts, then live by soonest end date, then paused/closed, cancelled last.
    // Unsorted, the 7 cancelled campaigns sat in between the live ones under "All".
    .sort((x, y) => {
      const rank: Record<string, number> = { DRAFT: 0, APPROVED: 1, PAUSED: 2, COLLECTIONS_CLOSED: 3, CANCELLED: 4 };
      const d = (rank[x.status] ?? 3) - (rank[y.status] ?? 3);
      if (d !== 0) return d;
      return (x.endDate ?? "9999").localeCompare(y.endDate ?? "9999");
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {/* The dashboard header already says "Sahas campaigns" — a second title here repeated it. */}
        <p className="m-0 text-sm text-stone-500">{rows ? `${rows.length} campaign${rows.length !== 1 ? "s" : ""}` : ""}</p>
        <button type="button" className={`${primary} ms-auto`} onClick={create} disabled={creating}>New campaign</button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search campaigns" placeholder="Search title or address" value={q} onChange={(e) => setQ(e.target.value)} className={`${field} max-w-xs`} />
        {["ALL", "DRAFT", "APPROVED", "PAUSED", "COLLECTIONS_CLOSED", "CANCELLED"].map((s) => (
          <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)}
            className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold ${filter === s ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white text-stone-600"}`}>
            {s === "ALL" ? "All" : STATUS_LABEL[s]}
            {rows && <span className="ms-1.5 tabular-nums opacity-70">{s === "ALL" ? rows.length : rows.filter((r) => r.status === s).length}</span>}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
      {rows === null && !error ? <p className="text-sm text-stone-500">Loading…</p> : (
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead><tr className="text-left text-xs text-stone-500">
              <th className="p-3 font-semibold">Campaign</th><th className="p-3 font-semibold">Status</th>
              <th className="p-3 font-semibold">Collects</th><th className="p-3 font-semibold">Ends</th><th className="p-3 font-semibold">Home</th><th className="p-3 font-semibold"><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={6} className="p-4 text-stone-500">No campaigns here.</td></tr>}
              {shown.map((r) => (
                <tr key={r.id} className="border-t border-stone-100 dark:border-zinc-800">
                  <td className="p-3">
                    <button type="button" onClick={() => onOpen(r.id)} className="cursor-pointer text-left font-semibold text-[#b04a15] underline underline-offset-2">{r.title || "Untitled"}</button>
                    <div className="text-xs text-stone-500">{r.slug ? `/sahas/${r.slug}` : "No page address yet"}</div>
                  </td>
                  <td className="p-3"><StatusChip status={r.status} publishAt={r.publishAt} /></td>
                  <td className="p-3">{[r.collectsItems && "Items", r.collectsMoney && "Money"].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="p-3 whitespace-nowrap">
                    {r.endDate ? new Date(`${r.endDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"}
                    {/* A live campaign past its end date still reads "Live"; flag it so it gets closed. */}
                    {r.endDate && r.status === "APPROVED" && new Date(`${r.endDate}T23:59:59`) < new Date() && (
                      <div className="text-xs font-semibold text-amber-700">Past end date</div>
                    )}
                  </td>
                  <td className="p-3">{r.featured ? "Featured" : "—"}</td>
                  <td className="p-3 text-right">
                    <div className="flex justify-end gap-2">
                      {(r.status === "APPROVED" || r.status === "PAUSED") && (
                        <button type="button" disabled={acting === r.id} onClick={() => void toggle(r)} className={secondary}>{r.status === "APPROVED" ? "Pause" : "Run"}</button>
                      )}
                      <button type="button" onClick={() => onOpen(r.id)} className={secondary}>{r.status === "CANCELLED" || r.status === "COLLECTIONS_CLOSED" ? "View" : "Edit"}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Editor ────────────────────────────────────────────────────────────────

type Tab = "details" | "page" | "items" | "offers" | "payments" | "outcome";

function CampaignEditor({ id, onBack }: { id: number; onBack: () => void }) {
  const [d, setD] = useState<SahasAdminDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("details");
  const load = useCallback(() => { setError(null); sahasAdmin.get(id).then(setD).catch((e) => setError(messageOf(e))); }, [id]);
  useEffect(load, [load]);

  if (!d) return <div className="flex flex-col gap-3"><button type="button" onClick={onBack} className="self-start text-sm text-stone-500">← CauseKind campaigns</button>
    {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : <p className="text-sm text-stone-500">Loading…</p>}</div>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onBack} className={secondary}>← All campaigns</button>
        <h2 className="m-0 text-xl font-bold">{d.title || "Untitled"}</h2>
        <StatusChip status={d.status} publishAt={d.publishAt} />
        {d.slug && d.status !== "DRAFT" && <a href={`/sahas/${d.slug}`} target="_blank" rel="noreferrer" className="ms-auto text-sm font-semibold text-[#b04a15]">View public page ↗</a>}
      </div>
      <div role="tablist" aria-label="Campaign sections" className="flex flex-wrap gap-2">
        {(["details", "page", "items", "offers", "payments", "outcome"] as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`min-h-[42px] cursor-pointer rounded-full border px-4 text-sm font-semibold transition-colors ${tab === t ? "border-[#b04a15] bg-[#b04a15] text-white" : "border-stone-300 bg-white text-stone-700 hover:border-[#b04a15] hover:text-[#b04a15] dark:border-zinc-700 dark:bg-zinc-900 dark:text-stone-300"}`}>
            {t === "details" ? "Details and publishing" : t === "page" ? "Page content" : t === "items" ? "Items" : t === "offers" ? "Offers and handovers" : t === "payments" ? "Payments" : "Updates and outcome"}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
      {tab === "details" && <Details d={d} onSaved={setD} onError={setError} />}
      {tab === "page" && <AdminSahasPageContent campaignId={d.id} d={d} onChanged={load} onError={setError} />}
      {tab === "items" && <Items d={d} onChanged={load} onError={setError} />}
      {tab === "offers" && <Offers campaignId={d.id} onError={setError} />}
      {tab === "payments" && <Payments campaignId={d.id} target={d.targetAmount} onError={setError} />}
      {tab === "outcome" && <UpdatesAndOutcome d={d} onError={setError} />}
    </div>
  );
}

function Details({ d, onSaved, onError }: { d: SahasAdminDetail; onSaved: (d: SahasAdminDetail) => void; onError: (m: string | null) => void }) {
  const [f, setF] = useState<SahasUpsert>({});
  const [busy, setBusy] = useState(false);
  const [publishAt, setPublishAt] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const v = <K extends keyof SahasUpsert>(k: K): SahasUpsert[K] => (k in f ? f[k] : (d as unknown as SahasUpsert)[k]);
  const set = <K extends keyof SahasUpsert>(k: K, val: SahasUpsert[K]) => setF((x) => ({ ...x, [k]: val }));
  // "Give in multiples of one unit" (a ration kit, a blanket). On: donations must be ₹unit, ₹2×unit and so on.
  const [unitOn, setUnitOn] = useState(Boolean(d.donationUnitAmount));
  const unitVal = Number(("donationUnitAmount" in f ? f.donationUnitAmount : d.donationUnitAmount) ?? 0);
  const toggleUnit = (on: boolean) => {
    setUnitOn(on);
    if (on) return;
    // Off: tell the server to clear it, but only if there is something saved to clear.
    if (d.donationUnitAmount) set("donationUnitAmount", 0);
    else setF((x) => { const { donationUnitAmount: _gone, ...rest } = x; return rest; });
  };
  // The smallest gift (never shown on the page; only mentioned to a donor who goes below it).
  const minVal = Number(("minDonationAmount" in f ? f.minDonationAmount : d.minDonationAmount) ?? 0);
  const dirty = Object.keys(f).length > 0;
  const live = d.status !== "DRAFT";

  const run = async (p: Promise<SahasAdminDetail>) => {
    setBusy(true); onError(null);
    try { const next = await p; onSaved(next); setF({}); setReason(""); changed(); }
    catch (e) { onError(messageOf(e)); } finally { setBusy(false); }
  };

  // Keeps unsaved form edits: only the cover and the version change.
  const uploadCover = async (file: File) => {
    setBusy(true); onError(null);
    try { onSaved(await sahasAdmin.uploadCover(d.id, file)); changed(); }
    catch (e) { onError(messageOf(e)); } finally { setBusy(false); }
  };

  const startV = v("startDate") as string | undefined;
  const endV = v("endDate") as string | undefined;
  const save = () => {
    const body = { ...f, version: d.version };
    if (startV && endV && endV < startV) { onError("The end date can't be before the start date."); return; }
    if (unitOn && Boolean(v("collectsMoney")) && !(unitVal > 0)) { onError("Enter the amount per unit, or turn off 'Only accept multiples of one unit'."); return; }
    if (body.slug !== undefined) {
      // The short name after /sahas/, never a full link: "Feeding Strays" becomes feeding-strays.
      const slug = slugify(body.slug);
      if (!slug || /^https?:/i.test(body.slug.trim())) { onError("Page address: enter a short name like feeding-strays, not a website link."); return; }
      body.slug = slug;
    }
    void run(sahasAdmin.update(d.id, body));
  };

  const text = (k: keyof SahasUpsert, label: string, opts: { area?: boolean; type?: string; disabled?: boolean; min?: string; max?: string; maxLength?: number } = {}) => (
    <label className="flex flex-col gap-1.5 text-sm font-semibold">
      {label}
      {opts.area
        ? <textarea maxLength={opts.maxLength} className={`${field} min-h-[120px] py-2 font-normal`} value={(v(k) as string | undefined) ?? ""} onChange={(e) => set(k, e.target.value as never)} />
        : <input type={opts.type ?? "text"} disabled={opts.disabled} min={opts.min} max={opts.max} maxLength={opts.maxLength} className={`${field} font-normal`} value={(v(k) as string | undefined) ?? ""} onChange={(e) => set(k, e.target.value as never)} />}
    </label>
  );

  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className={`${box} flex flex-col gap-4`}>
        <p className="m-0 text-sm font-semibold">What does this campaign collect?</p>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(v("collectsItems"))} onChange={(e) => set("collectsItems", e.target.checked)} /> Collects items</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(v("collectsMoney"))} onChange={(e) => set("collectsMoney", e.target.checked)} /> Collects money</label>
        </div>
        {Boolean(v("collectsMoney")) && (
          <label className="flex max-w-xs flex-col gap-1.5 text-sm font-semibold">Money target (₹)
            <input inputMode="numeric" maxLength={9} className={`${field} font-normal`} value={(v("targetAmount") as number | undefined) ?? ""} onChange={(e) => { const n = e.target.value.replace(/\D/g, "").replace(/^0+/, ""); set("targetAmount", n === "" ? undefined : Number(n)); }} />
          </label>
        )}
        {Boolean(v("collectsMoney")) && (
          <div className="flex flex-col gap-2 rounded-lg bg-stone-50 p-3 dark:bg-zinc-950">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={unitOn} onChange={(e) => toggleUnit(e.target.checked)} /> Only accept multiples of one unit
            </label>
            <p className="m-0 text-xs text-stone-500">For a ration kit or a blanket: with ₹800 per unit, donors can give ₹800, ₹1,600, ₹2,400 and so on, never ₹1,000. Off means any amount.</p>
            {unitOn && (
              <label className="flex max-w-xs flex-col gap-1.5 text-sm font-semibold">Amount per unit (₹)
                <input inputMode="numeric" maxLength={7} className={`${field} font-normal`} value={unitVal > 0 ? unitVal : ""}
                  onChange={(e) => { const n = e.target.value.replace(/\D/g, "").replace(/^0+/, ""); set("donationUnitAmount", n === "" ? 0 : Number(n)); }} />
              </label>
            )}
          </div>
        )}
        {Boolean(v("collectsMoney")) && (
          <div className="flex flex-col gap-2 rounded-lg bg-stone-50 p-3 dark:bg-zinc-950">
            <label className="flex max-w-xs flex-col gap-1.5 text-sm font-semibold">Smallest gift accepted (₹)
              <input inputMode="numeric" maxLength={7} className={`${field} font-normal`} value={minVal > 0 ? minVal : ""} placeholder="No minimum"
                onChange={(e) => { const n = e.target.value.replace(/\D/g, "").replace(/^0+/, ""); set("minDonationAmount", n === "" ? 0 : Number(n)); }} />
            </label>
            <p className="m-0 text-xs text-stone-500">Donors can give any amount at or above this. It is not shown on the page. Setting it also shows the &quot;How your contribution helps&quot; amounts as buttons on the donate form.</p>
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {text("title", "Title", { maxLength: 120 })}
          {text("slug", live ? "Page address (can't change once published)" : "Page address: short name, e.g. feeding-strays", { disabled: live, maxLength: 120 })}
          {text("city", "City / area", { maxLength: 100 })}
          {text("state", "State", { maxLength: 100 })}
          <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">Category (the tag on the campaign photo, e.g. Education)
            <input list="sahas-categories" maxLength={80} className={`${field} font-normal`} value={(v("category") as string | undefined) ?? ""} onChange={(e) => set("category", e.target.value)} />
            <datalist id="sahas-categories">
              {["Education", "Food security", "Community meals", "Healthcare", "Animal welfare", "Winter relief", "Disaster relief", "Women and children", "Elder care"].map((o) => <option key={o} value={o} />)}
            </datalist>
          </label>
          {text("startDate", "Start date", { type: "date", max: endV || undefined })}
          {text("endDate", "End date", { type: "date", min: startV || undefined })}
        </div>
        {text("summary", "Where your money goes (one or two lines; also the summary on campaign cards)", { maxLength: 300 })}
        {text("description", "Story (shown as \"The Need\")", { area: true, maxLength: 5000 })}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 text-sm font-semibold">
            <span>Cover photo</span>
            <label className={`${secondary} w-fit cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#b04a15] ${busy ? "pointer-events-none opacity-50" : ""}`}>
              {busy ? "Uploading…" : d.imageUrl ? "Change photo" : "Upload photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className="sr-only"
                onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void uploadCover(file); }} />
            </label>
            <span className="text-xs font-normal text-stone-500">JPG, PNG or WebP, up to 5 MB</span>
            {d.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.imageUrl} alt="" className="mt-1 h-24 w-40 rounded-lg object-cover" />
            )}
          </div>
          {text("coverAltText", "Cover photo description (alt text)", { maxLength: 300 })}
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(v("coverConsent"))} onChange={(e) => set("coverConsent", e.target.checked)} /> People shown in the cover photo agreed to it being public</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(v("featured"))} onChange={(e) => set("featured", e.target.checked)} /> Feature on the home page</label>
        <button type="button" className={`${primary} self-start`} disabled={!dirty || busy} onClick={save}>Save</button>
      </div>

      <div className="flex flex-col gap-4">
        <CampaignPhonePreview d={d} f={f} onEdit={(field, value) => set(field, value)} />
        {d.status === "DRAFT" && (
          <div className={`${box} flex flex-col gap-3`}>
            <h3 className="m-0 text-base font-bold">Ready to publish?</h3>
            {d.missingForPublish.length === 0
              ? <p className="m-0 text-sm text-emerald-800">Everything needed is in place.</p>
              : <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">{d.missingForPublish.map((m) => <li key={m} className="text-red-800">• {m}</li>)}</ul>}
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Publish at (leave empty for now)
              <input type="datetime-local" className={`${field} font-normal`} value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Note for the activity log
              <input className={`${field} font-normal`} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button type="button" className={primary} disabled={busy || dirty || d.missingForPublish.length > 0}
              onClick={() => run(sahasAdmin.publish(d.id, d.version, publishAt ? `${publishAt}:00` : null, note || null))}>
              {dirty ? "Save changes first" : d.missingForPublish.length ? `Publish · fix ${d.missingForPublish.length} first` : "Publish"}
            </button>
          </div>
        )}
        {(d.status === "APPROVED" || d.status === "PAUSED" || d.status === "DRAFT") && (
          <div className={`${box} flex flex-col gap-3`}>
            <h3 className="m-0 text-base font-bold">{d.status === "DRAFT" ? "Cancel draft" : "When live"}</h3>
            {d.pauseReason && <p className="m-0 text-sm text-amber-900">Paused: {d.pauseReason}</p>}
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Reason (shown publicly)
              <input className={`${field} font-normal`} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              {d.status === "APPROVED" && <button type="button" className={secondary} disabled={busy || !reason} onClick={() => run(sahasAdmin.transition(d.id, "pause", d.version, reason))}>Pause</button>}
              {d.status === "PAUSED" && <button type="button" className={secondary} disabled={busy} onClick={() => run(sahasAdmin.transition(d.id, "resume", d.version, reason || null))}>Resume</button>}
              {d.status !== "DRAFT" && <button type="button" className={secondary} disabled={busy || !reason} onClick={() => run(sahasAdmin.transition(d.id, "close", d.version, reason))}>Close</button>}
              <button type="button" className={`${btn} text-red-800`} disabled={busy || !reason} onClick={() => run(sahasAdmin.transition(d.id, "cancel", d.version, reason))}>Cancel campaign</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const EMPTY_LINE: SahasLineInput = { itemName: "", quantityNeeded: 1, handoverMode: "BOTH" };

function Items({ d, onChanged, onError }: { d: SahasAdminDetail; onChanged: () => void; onError: (m: string | null) => void }) {
  const [lines, setLines] = useState<SahasAdminLine[] | null>(null);
  const [draft, setDraft] = useState<SahasLineInput>(EMPTY_LINE);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { sahasAdmin.items(d.id).then(setLines).catch((e) => onError(messageOf(e))); }, [d.id, onError]);
  useEffect(load, [load]);
  const closed = d.status === "COLLECTIONS_CLOSED" || d.status === "CANCELLED";

  const add = async () => {
    setBusy(true); onError(null);
    try { await sahasAdmin.addItem(d.id, draft); setDraft(EMPTY_LINE); load(); onChanged(); changed(); }
    catch (e) { onError(messageOf(e)); } finally { setBusy(false); }
  };
  const remove = async (lineId: number) => {
    onError(null);
    try { await sahasAdmin.removeItem(d.id, lineId); load(); onChanged(); changed(); } catch (e) { onError(messageOf(e)); }
  };
  const inp = (k: keyof SahasLineInput, label: string, type = "text", maxLength = 200) => (
    <label className="flex flex-col gap-1 text-xs font-semibold">{label}
      <input type={type} maxLength={type === "number" ? undefined : maxLength} inputMode={k === "contactPhone" ? "numeric" : undefined} className={`${field} font-normal`} value={(draft[k] as string | number | undefined) ?? ""}
        min={k === "quantityNeeded" || k === "pickupRadiusKm" ? 1 : undefined} max={k === "quantityNeeded" ? 100000 : k === "pickupRadiusKm" ? 100 : undefined} step={k === "locationLatitude" || k === "locationLongitude" ? "any" : undefined}
        onChange={(e) => setDraft((x) => ({ ...x, [k]: type === "number" ? (e.target.value === "" ? undefined : Number(e.target.value)) : k === "contactPhone" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value }))} />
    </label>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead><tr className="text-left text-xs text-stone-500">
            <th className="p-3">Item</th><th className="p-3">Needed</th><th className="p-3">Pledged</th><th className="p-3">Received</th><th className="p-3">Handover</th><th className="p-3">Still missing</th><th className="p-3" />
          </tr></thead>
          <tbody>
            {lines?.length === 0 && <tr><td colSpan={7} className="p-4 text-stone-500">No items yet. Add the first one below.</td></tr>}
            {lines?.map((l) => (
              <tr key={l.id} className="border-t border-stone-100 align-top dark:border-zinc-800">
                <td className="p-3"><b>{l.itemName}</b><div className="text-xs text-stone-500">{[l.itemCondition, l.unit].filter(Boolean).join(" · ")}</div></td>
                <td className="p-3">{l.quantityNeeded}</td><td className="p-3">{l.quantityPledged}</td><td className="p-3">{l.quantityReceived}</td>
                <td className="p-3 text-xs">{l.handoverMode === "DROP_OFF" ? "Drop-off" : l.handoverMode === "PICKUP" ? `Pickup ${l.pickupRadiusKm ?? "?"} km` : `Both · ${l.pickupRadiusKm ?? "?"} km`}</td>
                <td className="p-3 text-xs text-red-800">{l.missing.join(", ") || <span className="text-emerald-800">Complete</span>}</td>
                <td className="p-3">{!closed && <button type="button" className={secondary} onClick={() => remove(l.id)}>{d.status === "DRAFT" && l.quantityPledged + l.quantityReceived === 0 ? "Remove" : "Close"}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!closed && (
        <div className={`${box} flex flex-col gap-3`}>
          <h3 className="m-0 text-base font-bold">Add an item</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {inp("itemName", "Item")}
            {inp("quantityNeeded", "Needed", "number")}
            {inp("unit", "Unit (e.g. piece)")}
            {inp("itemCondition", "Condition (e.g. New only)")}
            <label className="flex flex-col gap-1 text-xs font-semibold">Handover
              <Dropdown className={`${field} font-normal`} value={draft.handoverMode} onChange={(e) => setDraft((x) => ({ ...x, handoverMode: e.target.value as SahasLineInput["handoverMode"] }))}>
                <option value="BOTH">Drop-off and pickup</option><option value="DROP_OFF">Drop-off only</option><option value="PICKUP">Pickup only</option>
              </Dropdown>
            </label>
            {inp("availableDays", "Hours (e.g. Mon–Sat 10–6)")}
          </div>
          {draft.handoverMode !== "PICKUP" && <div className="grid grid-cols-1 gap-3">{inp("dropOffAddress", "Drop-off point (a staffed address, never a home)")}</div>}
          {draft.handoverMode !== "DROP_OFF" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              {inp("pickupRadiusKm", "Pickup radius (km)", "number")}
              {inp("locationCity", "Pickup centre: area")}
              {inp("locationLatitude", "Latitude", "number")}
              {inp("locationLongitude", "Longitude", "number")}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {inp("contactName", "Collection contact (private)")}
            {inp("contactPhone", "Contact phone (private)", "tel", 10)}
          </div>
          <button type="button" className={`${primary} self-start`} disabled={busy || !draft.itemName || !draft.quantityNeeded} onClick={add}>Add item</button>
        </div>
      )}
    </div>
  );
}

const WAITING = new Set(["PENDING_NGO_REVIEW", "SUBMITTED", "AI_ELIGIBILITY_SCREENING", "AI_COMPATIBILITY_SCREENING"]);
const READY = new Set(["NGO_ACCEPTED", "ADMIN_APPROVED", "HANDOVER_IN_PROGRESS", "HANDOVER_AT_RISK"]);
const OFFER_LABEL: Record<string, string> = {
  PENDING_NGO_REVIEW: "Waiting for review", NGO_ACCEPTED: "Ready for handover", HANDOVER_IN_PROGRESS: "Handover planned",
  HANDOVER_AT_RISK: "Handover at risk", ISSUE_WINDOW_OPEN: "Received", COMPLETED: "Received", NGO_DECLINED: "Declined",
  NEEDS_INFORMATION: "Asked for changes", WITHDRAWN: "Withdrawn", CANCELLED: "Cancelled",
};

function Offers({ campaignId, onError }: { campaignId: number; onError: (m: string | null) => void }) {
  const [offers, setOffers] = useState<NgoDriveOfferResponse[] | null>(null);
  const [codeFor, setCodeFor] = useState<number | null>(null);
  const [code, setCode] = useState("");
  const [qty, setQty] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { sahasAdmin.offers(campaignId).then(setOffers).catch((e) => onError(messageOf(e))); }, [campaignId, onError]);
  useEffect(load, [load]);

  const act = async (p: Promise<unknown>) => {
    setBusy(true); onError(null);
    try { await p; setCodeFor(null); setCode(""); setQty(""); load(); changed(); } catch (e) { onError(messageOf(e)); } finally { setBusy(false); }
  };
  const decline = (o: NgoDriveOfferResponse) => {
    const reason = window.prompt("Why is this offer declined? The donor sees this.");
    if (reason) void act(sahasAdmin.review(campaignId, o.id, "DECLINE", reason));
  };

  const waiting = (offers ?? []).filter((o) => WAITING.has(o.status)).length;
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm text-stone-600">{offers ? `${waiting} offer${waiting === 1 ? "" : "s"} waiting for review` : "Loading…"}</p>
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full min-w-[700px] border-collapse text-sm">
          <thead><tr className="text-left text-xs text-stone-500"><th className="p-3">Ref</th><th className="p-3">Donor</th><th className="p-3">Qty</th><th className="p-3">Handover</th><th className="p-3">Status</th><th className="p-3">Action</th></tr></thead>
          <tbody>
            {offers?.length === 0 && <tr><td colSpan={6} className="p-4 text-stone-500">No offers yet.</td></tr>}
            {offers?.map((o) => (
              <tr key={o.id} className="border-t border-stone-100 align-top dark:border-zinc-800">
                <td className="p-3">#{o.id}</td>
                <td className="p-3">{o.donorDisplayName}</td>
                <td className="p-3">{o.quantity ?? "—"}</td>
                <td className="p-3">{o.handoverMethod === "NGO_PICKUP" ? `Pickup${o.donorLocality ? ` · ${o.donorLocality}` : ""}` : "Drop-off"}</td>
                <td className="p-3">{OFFER_LABEL[o.status] ?? o.status}</td>
                <td className="p-3">
                  {o.status === "PENDING_NGO_REVIEW" && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={primary} disabled={busy} onClick={() => act(sahasAdmin.review(campaignId, o.id, "ACCEPT"))}>Accept</button>
                      {o.handoverMethod === "NGO_PICKUP" && <button type="button" className={secondary} disabled={busy} onClick={() => act(sahasAdmin.review(campaignId, o.id, "ASK_TO_DROP_OFF"))}>Ask to drop off</button>}
                      <button type="button" className={secondary} disabled={busy} onClick={() => decline(o)}>Decline</button>
                    </div>
                  )}
                  {READY.has(o.status) && (codeFor === o.id ? (
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="flex flex-col gap-1 text-xs font-semibold">Handover code
                        <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={`${field} w-28 font-normal tracking-[0.3em]`} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-semibold">Received
                        <input type="number" min={1} max={o.quantity} placeholder={String(o.quantity ?? "")} className={`${field} w-24 font-normal`} value={qty} onChange={(e) => setQty(e.target.value)} />
                      </label>
                      <button type="button" className={primary} disabled={busy || code.length < 4}
                        onClick={() => act(sahasAdmin.handover(campaignId, o.id, code, qty ? Number(qty) : undefined))}>Confirm</button>
                    </div>
                  ) : <button type="button" className={primary} onClick={() => { setCodeFor(o.id); setCode(""); setQty(""); }}>Enter handover code</button>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Updates and outcome (Phase C2b) ───────────────────────────────────────

function UpdatesAndOutcome({ d, onError }: { d: SahasAdminDetail; onError: (m: string | null) => void }) {
  const [list, setList] = useState<SahasUpdate[] | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [editing, setEditing] = useState<SahasUpdate | null>(null);
  const [outcome, setOutcome] = useState<SahasOutcome | null | undefined>(undefined);
  const [summary, setSummary] = useState("");
  const [leftover, setLeftover] = useState("");
  const [given, setGiven] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  // Before the first draft, the rows come from the item lines (received so far, nothing handed out).
  const [fallback, setFallback] = useState<SahasOutcome["lines"]>([]);
  const closed = d.status === "COLLECTIONS_CLOSED";

  const load = useCallback(() => {
    sahasAdmin.updates(d.id).then(setList).catch((e) => onError(messageOf(e)));
    sahasAdmin.items(d.id).then((ls) => setFallback(ls.filter((l) => l.status !== "PENDING_REVIEW" && l.status !== "CANCELLED")
      .map((l) => ({ driveId: l.id, itemName: l.itemName, received: l.quantityReceived, distributed: null })))).catch(() => setFallback([]));
    sahasAdmin.outcome(d.id).then((o) => {
      setOutcome(o ?? null);
      setSummary(o?.summary ?? ""); setLeftover(o?.leftoverNote ?? "");
      setGiven(Object.fromEntries((o?.lines ?? []).map((l) => [l.driveId, l.distributed == null ? "" : String(l.distributed)])));
    }).catch((e) => onError(messageOf(e)));
  }, [d.id, onError]);
  useEffect(load, [load]);

  const run = async (p: Promise<unknown>) => {
    setBusy(true); onError(null);
    try { await p; load(); changed(); return true; } catch (e) { onError(messageOf(e)); return false; } finally { setBusy(false); }
  };
  const publishUpdate = async () => {
    const ok = editing
      ? await run(sahasAdmin.correctUpdate(d.id, editing.id, editing.version ?? 0, title, body))
      : await run(sahasAdmin.postUpdate(d.id, title, body));
    if (ok) { setTitle(""); setBody(""); setEditing(null); }
  };
  const saveOutcome = () => run(sahasAdmin.saveOutcome(d.id, {
    summary, leftoverNote: leftover, version: outcome?.version ?? null,
    distributed: Object.fromEntries(Object.entries(given).map(([k, v]) => [Number(k), v === "" ? null : Number(v)])),
  }));
  const approved = outcome?.status === "APPROVED";

  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
      <div className={`${box} flex flex-col gap-3`}>
        <h3 className="m-0 text-base font-bold">{editing ? "Correct an update" : "Post an update"}</h3>
        {d.status === "DRAFT" ? <p className="m-0 text-sm text-stone-500">Updates can be posted once the campaign is published.</p> : (
          <>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Title<input className={`${field} font-normal`} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">What happened<textarea className={`${field} min-h-[100px] py-2 font-normal`} value={body} onChange={(e) => setBody(e.target.value)} /></label>
            <div className="flex gap-2">
              <button type="button" className={primary} disabled={busy || !title.trim() || !body.trim()} onClick={publishUpdate}>{editing ? "Publish correction" : "Publish update"}</button>
              {editing && <button type="button" className={secondary} onClick={() => { setEditing(null); setTitle(""); setBody(""); }}>Cancel</button>}
            </div>
            <p className="m-0 text-xs text-stone-500">Published at once. A correction shows its date on the public page.</p>
          </>
        )}
        <h3 className="m-0 mt-3 text-base font-bold">Published</h3>
        {list?.length === 0 && <p className="m-0 text-sm text-stone-500">No updates yet.</p>}
        {list?.map((u) => (
          <div key={u.id} className="flex items-start justify-between gap-3 rounded-lg border border-stone-200 p-3 text-sm dark:border-zinc-800">
            <div><b>{u.title}</b><div className="text-xs text-stone-500">{u.publishedAt?.slice(0, 10)}{u.correctedAt ? ` · corrected ${u.correctedAt.slice(0, 10)}` : ""}</div></div>
            <button type="button" className={secondary} onClick={() => { setEditing(u); setTitle(u.title); setBody(u.body); }}>Correct</button>
          </div>
        ))}
      </div>

      <div className={`${box} flex flex-col gap-3`}>
        <h3 className="m-0 text-base font-bold">Final outcome</h3>
        {!closed && !approved ? <p className="m-0 text-sm text-stone-500">Close the campaign first. The outcome records what was handed out.</p> : outcome === undefined ? <p className="m-0 text-sm text-stone-500">Loading…</p> : (
          <>
            {approved && <p className="m-0 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Approved by {outcome?.approvedBy} · drafted by {outcome?.submittedBy}. The campaign shows as completed.</p>}
            <p className="m-0 text-xs text-stone-500">Received comes from confirmed handovers and can&apos;t be changed here. Enter only what was handed out.</p>
            <table className="w-full border-collapse text-sm">
              <thead><tr className="text-left text-xs text-stone-500"><th className="py-2">Item</th><th className="py-2">Received</th><th className="py-2">Handed out</th><th className="py-2">Left over</th></tr></thead>
              <tbody>
                {(outcome?.lines ?? fallback).map((l) => {
                  const n = given[l.driveId] === "" || given[l.driveId] == null ? null : Number(given[l.driveId]);
                  return (
                    <tr key={l.driveId} className="border-t border-stone-100 dark:border-zinc-800">
                      <td className="py-2 font-semibold">{l.itemName}</td>
                      <td className="py-2"><span className="rounded bg-stone-100 px-2 py-1 font-semibold dark:bg-zinc-800">{l.received}</span></td>
                      <td className="py-2"><input type="number" min={0} max={l.received} aria-label={`${l.itemName} handed out`} disabled={approved} className={`${field} w-24`} value={given[l.driveId] ?? ""} onChange={(e) => setGiven((g) => ({ ...g, [l.driveId]: e.target.value }))} /></td>
                      <td className="py-2">{n == null ? "—" : l.received - n}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">What happened to anything left over
              <input disabled={approved} className={`${field} font-normal`} value={leftover} onChange={(e) => setLeftover(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Summary (public)
              <textarea disabled={approved} className={`${field} min-h-[90px] py-2 font-normal`} value={summary} onChange={(e) => setSummary(e.target.value)} />
            </label>
            {!approved && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondary} disabled={busy} onClick={() => void saveOutcome()}>Save draft</button>
                {outcome && <button type="button" className={primary} disabled={busy} onClick={() => void run(sahasAdmin.approveOutcome(d.id, outcome.version ?? 0))}>Approve and mark completed</button>}
              </div>
            )}
            {!approved && outcome && <p className="m-0 text-xs text-stone-500">Drafted by {outcome.submittedBy}. A different admin must approve.</p>}
          </>
        )}
      </div>
    </div>
  );
}

// ── Payments (Phase C3): this campaign's ledger; needs PAYMENT_REVIEW ──────

function Payments({ campaignId, target, onError }: { campaignId: number; target: number | null; onError: (m: string | null) => void }) {
  const [rows, setRows] = useState<SahasDonationRow[] | null>(null);
  useEffect(() => { sahasAdmin.donations(campaignId).then(setRows).catch((e) => onError(messageOf(e))); }, [campaignId, onError]);
  const done = (rows ?? []).filter((r) => r.status === "COMPLETED");
  const total = done.reduce((t, r) => t + r.amount, 0);
  const fees = done.reduce((t, r) => t + (r.platformFee ?? 0), 0);
  // Payments confirmed after the target was reached are kept (owner decision D12f).
  const surplus = target ? Math.max(0, total - target) : 0;
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-sm text-stone-600">{rows ? `Confirmed ₹${total.toLocaleString("en-IN")} from ${done.length} donation${done.length === 1 ? "" : "s"} · platform fee ₹${fees.toLocaleString("en-IN")}` : "Loading…"}</p>
      {surplus > 0 && <p className="m-0 text-sm font-semibold text-[#7a3410] dark:text-[#c45520]">{`Surplus ₹${surplus.toLocaleString("en-IN")} above the ₹${target!.toLocaleString("en-IN")} target`}</p>}
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead><tr className="text-left text-xs text-stone-500"><th className="p-3">Ref</th><th className="p-3">Donor</th><th className="p-3">Amount</th><th className="p-3">Fee</th><th className="p-3">Payment</th><th className="p-3">Documents</th><th className="p-3">Date</th><th className="p-3">Message for the children</th></tr></thead>
          <tbody>
            {rows?.length === 0 && <tr><td colSpan={8} className="p-4 text-stone-500">No donations yet.</td></tr>}
            {rows?.map((r) => (
              <tr key={r.id} className="border-t border-stone-100 dark:border-zinc-800">
                <td className="p-3">#{r.id}</td><td className="p-3">{r.donor}{r.anonymous ? " (hidden publicly)" : ""}</td>
                <td className="p-3">₹{r.amount.toLocaleString("en-IN")}</td><td className="p-3">₹{(r.platformFee ?? 0).toLocaleString("en-IN")}</td>
                <td className="p-3">{r.status}</td><td className="p-3">{r.documentsStatus ?? "—"}</td><td className="p-3">{r.createdAt.slice(0, 10)}</td><td className="min-w-[200px] whitespace-pre-line p-3 [overflow-wrap:anywhere]">{r.childMessage ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
