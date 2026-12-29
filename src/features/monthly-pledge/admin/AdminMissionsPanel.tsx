"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, missionAdmin, type MissionAdminDetail, type MissionAdminRow, type MissionMedia, type MissionStatus, type MissionUpdate } from "@/lib/api";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { Rows } from "@/features/sahas/AdminSahasPageContent";
import { CAUSES, inr } from "../causes";
import { fmtDay } from "../missionData";
import { MissionPreview } from "../MissionPage";
import { MAX_PHOTOS, MAX_PHOTO_MB, MAX_VIDEO_MB, draftFor, fileProblem, formOf, inputOf, previewOf, slugify, type MissionForm } from "./missionForm";

/**
 * Monthly missions (owner, 2026-12-24): the causes donors pledge to every month, kept apart from CauseKind
 * Campaigns. An admin writes the page, makes it live, and posts updates with photos or a short video.
 * No goal and no end date. Every save sends the mission's version; a 409 means reload.
 */
export function AdminMissionsPanel() {
  const [openId, setOpenId] = useState<number | null>(null);
  return openId === null ? <MissionList onOpen={setOpenId} /> : <MissionEditor key={openId} id={openId} onBack={() => setOpenId(null)} />;
}

const box = "rounded-xl border border-stone-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900";
const field = "min-h-[42px] w-full rounded-lg border border-stone-300 bg-white px-3 text-sm font-normal dark:border-zinc-700 dark:bg-zinc-950";
const btn = "inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-lg px-4 text-sm font-semibold disabled:cursor-default disabled:opacity-50";
const primary = `${btn} bg-[#b04a15] text-white hover:bg-[#9a3f10]`;
const secondary = `${btn} border border-stone-300 bg-white text-stone-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-stone-100`;
const danger = `${btn} bg-red-700 text-white hover:bg-red-800`;
const hint = "m-0 text-xs font-normal text-stone-500 dark:text-stone-400";

const messageOf = (e: unknown) => e instanceof ApiError
  ? e.status === 409 ? "Someone else changed this mission. Reload the page to see the latest." : e.message
  : "Something went wrong. Try again.";

const LABEL: Record<MissionStatus, string> = { DRAFT: "Draft", LIVE: "Live", PAUSED: "Paused", CLOSED: "Closed" };
const TONE: Record<MissionStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700", LIVE: "bg-emerald-50 text-emerald-800", PAUSED: "bg-amber-50 text-amber-900", CLOSED: "bg-stone-100 text-stone-700",
};
const Chip = ({ status }: { status: MissionStatus }) =>
  <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[status]}`}>{LABEL[status]}</span>;

// ── List ──────────────────────────────────────────────────────────────────

/** How long the list may load before the page says why it is slow. The server and its database sleep when unused. */
const SLOW_MS = 5000;

function MissionList({ onOpen }: { onOpen: (id: number) => void }) {
  const [rows, setRows] = useState<MissionAdminRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [slow, setSlow] = useState(false);
  const attempt = useRef(0);
  // Try again can start a second request while the first still waits: either answer is good, only the newest failure counts.
  const load = useCallback(() => {
    const mine = ++attempt.current;
    missionAdmin.list().then((r) => { setRows(r); setError(null); }).catch((e) => { if (mine === attempt.current) setError(messageOf(e)); });
  }, []);
  useEffect(load, [load]);
  const loading = rows === null && !error;
  useEffect(() => {
    if (!loading || slow) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [loading, slow]);
  const retry = () => { setError(null); setSlow(false); load(); };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 max-w-2xl text-sm text-stone-600 dark:text-stone-300">A live mission stays open with no end date. Donors see only live missions; drafts, paused and closed ones are not listed.</p>
        <button type="button" className={`${primary} ms-auto`} disabled={rows === null} onClick={() => setAdding(!adding)} aria-expanded={adding}>New mission</button>
      </div>
      {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
      {adding && rows && <NewMission taken={rows.map((r) => r.slug)} onCreated={onOpen} onError={setError} />}
      {rows === null ? (
        <div className="flex flex-col items-start gap-3">
          {loading && <p role="status" className="m-0 text-sm text-stone-500 dark:text-stone-400">{slow ? "This is taking longer than usual. The server may be waking up, which can take up to a minute." : "Loading…"}</p>}
          {(slow || error) && <button type="button" className={secondary} onClick={retry}>Try again</button>}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead><tr className="text-left text-xs text-stone-500">
              <th className="p-3 font-semibold">Mission</th><th className="p-3 font-semibold">Status</th><th className="p-3 font-semibold">Monthly donors</th>
              <th className="p-3 font-semibold">Each month</th><th className="p-3 font-semibold">Given so far</th><th className="p-3"><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={6} className="p-4 text-stone-500">No missions yet. Choose New mission to write the first one.</td></tr>}
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-stone-100 dark:border-zinc-800">
                  <td className="p-3">
                    <button type="button" onClick={() => onOpen(r.id)} className="cursor-pointer text-left font-semibold text-[#b04a15] underline underline-offset-2">{r.name}</button>
                    {r.status !== "CLOSED" && <div className="text-xs text-stone-500">/monthly-pledge/{r.slug}</div>}
                  </td>
                  <td className="p-3"><Chip status={r.status} /></td>
                  <td className="p-3 tabular-nums">{r.activePledges}</td>
                  <td className="p-3 tabular-nums">{inr(r.monthlyTotal)}</td>
                  <td className="p-3 tabular-nums">{inr(r.raised)}</td>
                  <td className="p-3 text-right"><button type="button" onClick={() => onOpen(r.id)} className={secondary}>{r.status === "CLOSED" ? "View" : "Edit"}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function NewMission({ taken, onCreated, onError }: { taken: string[]; onCreated: (id: number) => void; onError: (m: string | null) => void }) {
  const free = CAUSES.filter((c) => !taken.includes(c.slug));
  const [pick, setPick] = useState<string>(free[0]?.slug ?? "");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const create = async () => {
    const body = draftFor(pick) ?? { name, slug: slugify(name) };
    if (!body.slug) { onError("Enter a name in English letters or numbers."); return; }
    setBusy(true); onError(null);
    try { onCreated((await missionAdmin.create(body)).id); } catch (e) { onError(messageOf(e)); setBusy(false); }
  };
  return (
    <div className={`${box} flex flex-col gap-3`}>
      <label className="flex max-w-md flex-col gap-1.5 text-sm font-semibold">Cause
        <select className={field} value={pick} onChange={(e) => setPick(e.target.value)}>
          {free.map((c) => <option key={c.slug} value={c.slug}>{c.title}</option>)}
          <option value="">Another cause</option>
        </select>
      </label>
      {pick === "" && (
        <label className="flex max-w-md flex-col gap-1.5 text-sm font-semibold">Name of the new cause
          <input className={field} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Clean Water" />
        </label>
      )}
      <p className={hint}>{pick === "" ? "Starts empty. Write as much or as little as you like, then make it live." : "Starts as a draft with the text its page shows today, ready to edit."}</p>
      <button type="button" className={`${primary} self-start`} disabled={busy || (pick === "" && !name.trim())} onClick={() => void create()}>{busy ? "Creating…" : "Create draft"}</button>
    </div>
  );
}

// ── Editor ────────────────────────────────────────────────────────────────

type Tab = "page" | "updates" | "preview";
const TABS: [Tab, string][] = [["page", "Page"], ["updates", "Updates"], ["preview", "Preview"]];

function MissionEditor({ id, onBack }: { id: number; onBack: () => void }) {
  const [d, setD] = useState<MissionAdminDetail | null>(null);
  const [f, setF] = useState<MissionForm | null>(null);
  const [saved, setSaved] = useState(true);
  const [tab, setTab] = useState<Tab>("page");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    missionAdmin.get(id).then((x) => { setD(x); setF(formOf(x)); }).catch((e) => setError(messageOf(e)));
  }, [id]);

  if (!d || !f) return (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={onBack} className={`${secondary} self-start`}>← All missions</button>
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : <p className="text-sm text-stone-500">Loading…</p>}
    </div>
  );

  const closed = d.status === "CLOSED";
  const change = (x: Partial<MissionForm>) => { setSaved(false); setF({ ...f, ...x }); };
  /** `keep`: the change was not to the form, so what is typed stays. */
  const run = async (p: Promise<MissionAdminDetail>, keep = false) => {
    setBusy(true); setError(null);
    try { const next = await p; setD(next); if (!keep) { setF(formOf(next)); setSaved(true); } return next; }
    catch (e) { setError(messageOf(e)); return null; } finally { setBusy(false); }
  };
  /** Saves what is typed first, so one click is enough. */
  const goLive = async () => {
    let version = d.version;
    if (!saved) {
      const next = await run(missionAdmin.update(d.id, inputOf(f, version)));
      if (!next) return false;
      version = next.version;
    }
    return (await run(missionAdmin.move(d.id, "live", version))) !== null;
  };
  const leave = () => { if (saved || window.confirm("Leave without saving your changes?")) onBack(); };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={leave} className={secondary}>← All missions</button>
        <h2 className="m-0 text-xl font-bold">{d.name}</h2>
        <Chip status={d.status} />
        {(d.status === "LIVE" || d.status === "PAUSED") && <a href={`/monthly-pledge/${d.slug}`} target="_blank" rel="noreferrer" className="ms-auto text-sm font-semibold text-[#b04a15]">View public page ↗</a>}
      </div>
      <div role="tablist" aria-label="Mission sections" className="flex flex-wrap gap-2">
        {TABS.map(([t, label]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`min-h-[42px] cursor-pointer rounded-full border px-4 text-sm font-semibold ${tab === t ? "border-[#b04a15] bg-[#b04a15] text-white" : "border-stone-300 bg-white text-stone-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-stone-300"}`}>
            {label}{t === "updates" && d.updates.length > 0 ? ` (${d.updates.length})` : ""}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
      {tab === "preview" ? (
        <div className="overflow-hidden rounded-xl border border-stone-200 dark:border-zinc-800">
          {!saved && <p className="m-0 bg-amber-50 px-4 py-2 text-sm text-amber-900">This shows your unsaved changes.</p>}
          <MissionPreview mission={previewOf(d, f)} />
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          {tab === "page"
            ? <PageForm d={d} f={f} change={change} busy={busy} closed={closed} saved={saved} onError={setError}
                onSave={() => run(missionAdmin.update(d.id, inputOf(f, d.version)))} onCover={(file) => run(missionAdmin.uploadCover(d.id, d.version, file), true)} />
            : <Updates d={d} onError={setError} onChanged={(updates) => setD({ ...d, updates })} />}
          <Status d={d} saved={saved} busy={busy} onMove={(to) => (to === "live" ? goLive() : run(missionAdmin.move(d.id, to, d.version), true))} />
        </div>
      )}
    </div>
  );
}

function Status({ d, saved, busy, onMove }: { d: MissionAdminDetail; saved: boolean; busy: boolean; onMove: (to: "live" | "pause" | "close") => Promise<unknown> }) {
  const [closing, setClosing] = useState(false);
  return (
    <aside className="flex flex-col gap-4 xl:sticky xl:top-24">
      <section className={`${box} flex flex-col gap-3`} aria-label="Status">
        <div className="flex items-center gap-2"><h3 className="m-0 text-base font-bold">Status</h3><Chip status={d.status} /></div>
        <p className="m-0 text-sm text-stone-600 dark:text-stone-300">{{
          DRAFT: "Only admins can see it.",
          LIVE: "Open for new pledges, with no end date.",
          PAUSED: "No new pledges, and not listed for donors. Pledges already running are still charged every month.",
          CLOSED: "Closed for good. It takes no pledges and donors no longer see it.",
        }[d.status]}</p>
        {(d.status === "DRAFT" || d.status === "PAUSED") && (
          <>
            {d.missing.length > 0 && <p className="m-0 text-sm">You added photos, so tick the box under the cover photo to say everyone shown agreed.</p>}
            <button type="button" className={primary} disabled={busy} onClick={() => void onMove("live")}>{d.status === "PAUSED" ? "Go live again" : "Go live"}</button>
            <p className={hint}>{saved ? "Nothing in the form is compulsory. The page leaves out what is empty." : "This also saves your changes."}</p>
          </>
        )}
        {d.status === "LIVE" && <button type="button" className={secondary} disabled={busy} onClick={() => void onMove("pause")}>Pause new pledges</button>}
        {d.status !== "CLOSED" && (closing ? (
          <div role="alertdialog" aria-labelledby="close-h" className="flex flex-col gap-3 rounded-lg border border-red-300 p-3 text-sm">
            <b id="close-h">Close this mission for good?</b>
            <p className="m-0">{d.openPledges > 0
              ? `${d.openPledges} ${d.openPledges === 1 ? "pledge" : "pledges"} will stop, and each donor gets an email. This can't be undone.`
              : "No one is pledging to it. This can't be undone."}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={danger} disabled={busy} onClick={() => void onMove("close").then((ok) => { if (ok) setClosing(false); })}>Yes, close it</button>
              <button type="button" className={secondary} disabled={busy} onClick={() => setClosing(false)}>Keep it</button>
            </div>
          </div>
        ) : <button type="button" className="cursor-pointer self-start text-sm font-semibold text-red-800 dark:text-red-400" onClick={() => setClosing(true)}>Close for good</button>)}
        {d.status === "CLOSED" && d.openPledges > 0 && (
          <p role="alert" className="m-0 text-sm text-red-700">{d.openPledges} {d.openPledges === 1 ? "pledge has" : "pledges have"} not stopped yet. We try again every 6 hours.</p>
        )}
      </section>
      <section className={`${box} flex flex-col gap-2`} aria-label="Pledges">
        <h3 className="m-0 text-base font-bold">Pledges</h3>
        <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
          <dt>Monthly donors</dt><dd className="m-0 font-semibold tabular-nums">{d.activePledges}</dd>
          <dt>Each month</dt><dd className="m-0 font-semibold tabular-nums">{inr(d.monthlyTotal)}</dd>
          <dt>Given so far</dt><dd className="m-0 font-semibold tabular-nums">{inr(d.raised)}</dd>
        </dl>
        <p className={hint}>Only admins see these. They are not on the public page.</p>
      </section>
    </aside>
  );
}

function PageForm({ d, f, change, busy, closed, saved, onSave, onCover, onError }: {
  d: MissionAdminDetail; f: MissionForm; change: (x: Partial<MissionForm>) => void; busy: boolean; closed: boolean; saved: boolean;
  onSave: () => Promise<unknown>; onCover: (file: File) => Promise<unknown>; onError: (m: string | null) => void;
}) {
  const text = (k: "name" | "slug" | "sortOrder" | "imageAlt" | "headline" | "message" | "whoFor" | "whyMonthly", label: string, max: number, opts: { area?: boolean; off?: boolean; note?: string } = {}) => (
    <label className="flex flex-col gap-1.5 text-sm font-semibold">{label}
      {opts.area
        ? <textarea className={`${field} min-h-[88px] py-2`} maxLength={max} value={f[k]} onChange={(e) => change({ [k]: e.target.value })} />
        : <input className={field} maxLength={max} disabled={opts.off} value={f[k]} onChange={(e) => change({ [k]: e.target.value })} />}
      {opts.note && <span className={hint}>{opts.note}</span>}
    </label>
  );
  const section = (title: string, children: React.ReactNode, note?: string) => (
    <section className={`${box} flex flex-col gap-4`}><div><h3 className="m-0 text-base font-bold">{title}</h3>{note && <p className={`${hint} mt-1`}>{note}</p>}</div>{children}</section>
  );
  return (
    <fieldset disabled={closed} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
      {section("Basics", <>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {text("name", "Name", 120)}
          {text("slug", "Page address", 60, { off: d.slugFixed, note: d.slugFixed ? "Can't change after it has been live." : `causekind.com/monthly-pledge/${f.slug || "…"}` })}
        </div>
        {text("headline", "Headline", 160)}
        <div className="flex flex-col gap-2 text-sm font-semibold">
          <span>Cover photo</span>
          {d.imageUrl
            // eslint-disable-next-line @next/next/no-img-element -- admin upload
            ? <img src={resolveMediaUrl(d.imageUrl) ?? undefined} alt="" className="h-28 w-48 rounded-lg object-cover" />
            : <p className={hint}>{CAUSES.some((c) => c.slug === f.slug) ? "Using the website's own photo for this cause. Upload one to replace it." : "Optional. Without one, the page shows a plain dark background."}</p>}
          <FilePick label={d.imageUrl ? "Change photo" : "Upload photo"} accept="image/jpeg,image/png,image/webp" busy={busy}
            onPick={(files) => { const bad = fileProblem(files[0], [], { photos: 1, videos: 0 }); if (bad) onError(bad); else void onCover(files[0]); }} />
          <span className={hint}>JPG, PNG or WebP, up to {MAX_PHOTO_MB} MB. A new cover shows as soon as it is uploaded.</span>
        </div>
        {text("imageAlt", "What the cover photo shows (for people who can't see it)", 300)}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={f.photoConsent} onChange={(e) => change({ photoConsent: e.target.checked })} /> Everyone shown in the cover and page photos agreed to it. For children, a parent or guardian agreed.</label>
      </>)}
      {section("Story", <>
        {text("message", "What this mission does", 2000, { area: true })}
        {text("whoFor", "Who it helps", 500, { area: true })}
        {text("whyMonthly", "Why every month", 500, { area: true })}
      </>)}
      {section("Amounts", <>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <label key={i} className="flex flex-col gap-1.5 text-sm font-semibold">Suggested amount {i + 1} (₹)
              <input className={field} inputMode="numeric" maxLength={6} value={f.amounts[i] ?? ""} onChange={(e) => {
                const next = [0, 1, 2].map((n) => f.amounts[n] ?? ""); next[i] = e.target.value.replace(/\D/g, ""); change({ amounts: next });
              }} />
            </label>
          ))}
        </div>
        <Rows title="What an amount pays for (up to 6)" rows={f.prices} max={6} blank={{ amount: "", text: "" }}
          cols={[{ key: "amount", label: "Amount in ₹" }, { key: "text", label: "What it pays for, e.g. one ration kit" }]} onChange={(prices) => change({ prices })} />
      </>, "Donors can always type another amount from ₹50 to ₹1,00,000. Use only real costs. A price shows once it has both an amount and what it pays for.")}
      {section("Facts", <Rows title="Up to 3" rows={f.facts} max={3} blank={{ figure: "", text: "", source: "", href: "" }}
        cols={[{ key: "figure", label: "Figure, e.g. 35.5%" }, { key: "source", label: "Source and year" }, { key: "text", label: "The sentence after the figure", area: true }, { key: "href", label: "Link to the source, starting with https://" }]}
        onChange={(facts) => change({ facts })} />, "Shown under \"Why this matters\" once it has a figure and a sentence. Add the source too, so donors can check it.")}
      {section("Photos on the page", <MediaPick missionId={d.id} media={f.gallery} photos={12} videos={0} onChange={(gallery) => change({ gallery })} onError={onError} />, "Shown under \"From the field\". Saved with the form.")}
      {section("Questions and answers", <Rows title="Up to 12" rows={f.faqs} max={12} blank={{ question: "", answer: "" }}
        cols={[{ key: "question", label: "Question", area: true }, { key: "answer", label: "Answer", area: true }]} onChange={(faqs) => change({ faqs })} />, "Leave empty to show the usual questions about receipts, fees and stopping.")}
      {section("Order on the page", text("sortOrder", "Position (lowest first)", 3))}
      {!closed && (
        <div className="sticky bottom-3 z-10 flex items-center gap-3 self-start rounded-xl border border-stone-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
          <button type="button" className={primary} disabled={busy || saved} onClick={() => void onSave()}>{busy ? "Saving…" : "Save"}</button>
          <span role="status" className="pe-2 text-sm text-stone-600 dark:text-stone-300">{saved ? "All changes saved" : d.status === "DRAFT" ? "Not saved yet" : "Not saved yet. Donors still see the old version."}</span>
        </div>
      )}
    </fieldset>
  );
}

function FilePick({ label, accept, busy, multiple, onPick }: { label: string; accept: string; busy: boolean; multiple?: boolean; onPick: (files: File[]) => void }) {
  return (
    <label className={`${secondary} w-fit focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#b04a15] ${busy ? "pointer-events-none opacity-50" : ""}`}>
      {busy ? "Working…" : label}
      <input type="file" className="sr-only" accept={accept} multiple={multiple} disabled={busy}
        onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; if (files.length) onPick(files); }} />
    </label>
  );
}

function MediaPick({ missionId, media, photos, videos, onChange, onError }: { missionId: number; media: MissionMedia[]; photos: number; videos: number; onChange: (m: MissionMedia[]) => void; onError: (m: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const add = async (files: File[]) => {
    setBusy(true); onError(null);
    let next = media;
    try {
      for (const file of files) {
        const bad = fileProblem(file, next, { photos, videos });
        if (bad) { onError(`${file.name}: ${bad}`); break; }
        next = [...next, await missionAdmin.uploadMedia(missionId, file)];
      }
    } catch (e) { onError(messageOf(e)); } finally { setBusy(false); if (next !== media) onChange(next); }
  };
  return (
    <div className="flex flex-col gap-2">
      {media.map((x, i) => (
        <div key={x.file ?? i} className="flex flex-wrap items-center gap-3 rounded-lg bg-stone-50 p-2.5 dark:bg-zinc-950">
          {x.video
            ? <video src={resolveMediaUrl(x.url) ?? undefined} preload="metadata" muted controls className="h-20 w-32 rounded-lg bg-black object-contain" />
            // eslint-disable-next-line @next/next/no-img-element -- admin upload
            : <img src={resolveMediaUrl(x.url) ?? undefined} alt="" className="h-20 w-20 rounded-lg object-cover" />}
          <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-xs font-semibold">What it shows
            <input className={field} maxLength={300} value={x.alt ?? ""} onChange={(e) => onChange(media.map((y, n) => (n === i ? { ...y, alt: e.target.value } : y)))} />
          </label>
          <button type="button" className="cursor-pointer text-xs font-semibold text-red-800 dark:text-red-400" onClick={() => onChange(media.filter((_, n) => n !== i))}>Remove</button>
        </div>
      ))}
      <FilePick label={videos ? "Add photos or a video" : "Add photos"} busy={busy} multiple onPick={(files) => void add(files)}
        accept={`image/jpeg,image/png,image/webp${videos ? ",video/mp4" : ""}`} />
      <span className={hint}>{videos ? `Up to ${photos} photos (JPG, PNG or WebP, ${MAX_PHOTO_MB} MB each) and 1 MP4 video of up to ${MAX_VIDEO_MB} MB.` : `Up to ${photos} photos. JPG, PNG or WebP, ${MAX_PHOTO_MB} MB each.`}</span>
    </div>
  );
}

// ── Updates ───────────────────────────────────────────────────────────────

function Updates({ d, onChanged, onError }: { d: MissionAdminDetail; onChanged: (u: MissionUpdate[]) => void; onError: (m: string | null) => void }) {
  const [editing, setEditing] = useState<number | null>(null);
  const [posted, setPosted] = useState(0);
  const [removing, setRemoving] = useState<number | null>(null);
  const canPost = d.status !== "DRAFT";
  const remove = async (u: MissionUpdate) => {
    onError(null);
    try { await missionAdmin.removeUpdate(d.id, u.id, u.version); onChanged(d.updates.filter((x) => x.id !== u.id)); setRemoving(null); }
    catch (e) { onError(messageOf(e)); }
  };
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className={`${box} flex flex-col gap-3`}>
        <h3 className="m-0 text-base font-bold">Add an update</h3>
        {canPost ? <UpdateForm key={posted} missionId={d.id} onError={onError} onDone={(u) => { onChanged([u, ...d.updates]); setPosted(posted + 1); }} />
          : <p className="m-0 text-sm text-stone-600 dark:text-stone-300">Make the mission live first. Updates then show on its page straight away.</p>}
      </section>
      {d.updates.map((u) => (
        <section key={u.id} className={`${box} flex flex-col gap-3`} aria-label={u.title || "Update"}>
          {editing === u.id
            ? <UpdateForm missionId={d.id} update={u} onError={onError} onCancel={() => setEditing(null)} onDone={(n) => { onChanged(d.updates.map((x) => (x.id === n.id ? n : x))); setEditing(null); }} />
            : <>
                <div className="flex flex-wrap items-baseline gap-2">
                  <b>{u.title || "Update"}</b>
                  {u.delivered && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">Delivered</span>}
                  <span className="text-xs text-stone-500">{fmtDay(u.publishedAt)}{u.correctedAt ? ` · corrected ${fmtDay(u.correctedAt)}` : ""}</span>
                </div>
                <p className="m-0 whitespace-pre-line text-sm">{u.note}</p>
                {u.media.length > 0 && <p className={hint}>{u.media.filter((x) => !x.video).length} photos{u.media.some((x) => x.video) ? ", 1 video" : ""}</p>}
                {removing === u.id
                  ? <div className="flex flex-wrap items-center gap-2 text-sm"><span>Take this update off the page?</span><button type="button" className={danger} onClick={() => void remove(u)}>Yes, remove</button><button type="button" className={secondary} onClick={() => setRemoving(null)}>Keep it</button></div>
                  : <div className="flex gap-2"><button type="button" className={secondary} onClick={() => setEditing(u.id)}>Correct</button><button type="button" className={secondary} onClick={() => setRemoving(u.id)}>Remove</button></div>}
              </>}
        </section>
      ))}
    </div>
  );
}

function UpdateForm({ missionId, update, onDone, onCancel, onError }: { missionId: number; update?: MissionUpdate; onDone: (u: MissionUpdate) => void; onCancel?: () => void; onError: (m: string | null) => void }) {
  const [title, setTitle] = useState(update?.title ?? "");
  const [note, setNote] = useState(update?.note ?? "");
  const [delivered, setDelivered] = useState(update?.delivered ?? false);
  const [media, setMedia] = useState<MissionMedia[]>(update?.media ?? []);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true); onError(null);
    const body = { title, note, delivered, media, consent, version: update?.version };
    try { onDone(update ? await missionAdmin.correctUpdate(missionId, update.id, body) : await missionAdmin.postUpdate(missionId, body)); }
    catch (e) { onError(messageOf(e)); setBusy(false); }
  };
  return (
    <>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">Title
        <input className={field} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 40 ration kits handed out in Palghar" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">Note
        <textarea className={`${field} min-h-[110px] py-2`} maxLength={5000} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <MediaPick missionId={missionId} media={media} photos={MAX_PHOTOS} videos={1} onChange={setMedia} onError={onError} />
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={delivered} onChange={(e) => setDelivered(e.target.checked)} /> This was delivered. Shows a green &quot;Delivered&quot; badge.</label>
      {media.length > 0 && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Everyone shown agreed to it. For children, a parent or guardian agreed.</label>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} disabled={busy || (!title.trim() && !note.trim() && media.length === 0) || (media.length > 0 && !consent)} onClick={() => void send()}>{busy ? "Saving…" : update ? "Save correction" : "Post update"}</button>
        {onCancel && <button type="button" className={secondary} onClick={onCancel}>Cancel</button>}
      </div>
    </>
  );
}
