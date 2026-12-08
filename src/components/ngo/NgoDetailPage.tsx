"use client";

import { useEffect, useState, type ReactNode } from "react";
import { toast } from "@/lib/toast";
import { ArrowLeft, ExternalLink, FileText, Loader2, Pencil, Power, Trash2, UserRound, Check, X } from "lucide-react";
import {
  ApiError, adminGetNgoApplication, adminGetNgoEvidenceLink, getNgoDetail, superAdminDelete, superAdminUpdate,
  type ApiConflictError, type NgoDetail, type NgoReviewDetail, type NgoReviewFile,
} from "@/lib/api";
import { saTheme, type SaTheme } from "@/components/super-admin/saTheme";
import { NgoProgressBadge } from "@/components/ngo/NgoRegistrationsPanel";
import { DriveDraftBadge, when } from "@/components/ngo/NgoDirectoryPanel";
import { correctionFieldLabel } from "@/features/ngo-registration/ngoRegistrationModel";

/**
 * One NGO, on one page: header with progress and (super admin) actions, then tabs.
 * Documents, photos, representatives and the review history come from the latest
 * application's review detail (the same data the admin NGO review screen uses);
 * files open through the same short-lived signed link.
 */

type Tab = "overview" | "documents" | "photos" | "representatives" | "application" | "drives" | "offers" | "activity" | "changes";
type Row = Record<string, unknown>;

const nice = (v: unknown) => {
  if (v == null || v === "") return "—";
  const s = String(v);
  return s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");
};
const txt = (v: unknown) => (v == null || v === "" ? "—" : String(v));

/** Document groups, by wizard document id ("documents.<id>"). */
const DOC_GROUPS: { title: string; ids: string[] }[] = [
  { title: "Registration", ids: ["trust-reg-cert", "society-reg-cert", "coi", "cin", "s8-licence"] },
  { title: "Founding / legal", ids: ["trust-deed", "trustee-info", "society-moa", "society-bye-laws", "governing-body", "s8-moa", "s8-aoa", "director-info"] },
  { title: "Tax & certificates", ids: ["pan", "cert-12a", "cert-80g", "darpan"] },
  { title: "Bank & finance", ids: ["bank-proof", "financials"] },
  { title: "Authorisation", ids: ["authorization-letter"] },
];
const docId = (field?: string) => (field?.startsWith("documents.") ? field.slice(10) : null);

const APPLICATION_STATUS = ["PENDING_VERIFICATION", "UNDER_REVIEW", "NEEDS_INFORMATION", "APPROVED", "REJECTED"];

export function NgoDetailPage({
  scope, userId, isDark = true, onBack, onOpenUser,
}: {
  scope: "admin" | "super-admin";
  userId: number;
  isDark?: boolean;
  onBack: () => void;
  onOpenUser?: (userId: number) => void;
}) {
  const t = saTheme(isDark);
  const superAdmin = scope === "super-admin";
  const [data, setData] = useState<NgoDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<Tab>("overview");
  const [review, setReview] = useState<NgoReviewDetail | null>(null);
  const [reviewState, setReviewState] = useState<"idle" | "loading" | "failed">("idle");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setFailed(false);
    getNgoDetail(scope, userId).then((d) => { if (live) setData(d); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [scope, userId, reloadKey]);

  // Review detail (documents, photos, representatives, history) — loaded once, when first needed.
  const needsReview = tab === "documents" || tab === "photos" || tab === "representatives" || tab === "application";
  const appId = data?.latestApplicationId ?? null;
  // Not cancelled on re-render: setting "loading" re-runs this effect, and a cleanup that
  // dropped the response left the tab spinning forever. A stale answer for another
  // application is ignored by comparing ids instead.
  useEffect(() => {
    if (!needsReview || !appId || review || reviewState !== "idle") return;
    setReviewState("loading");
    adminGetNgoApplication(appId)
      .then((r) => { if (r.application?.applicationId === appId) { setReview(r); setReviewState("idle"); } })
      .catch(() => setReviewState("failed"));
  }, [needsReview, appId, review, reviewState]);

  function openFile(file: NgoReviewFile) {
    if (!appId) return;
    const w = window.open("", "_blank");
    adminGetNgoEvidenceLink(appId, file)
      .then((r) => { if (w) w.location.href = r.url; else window.open(r.url, "_blank", "noopener"); })
      .catch(() => { w?.close(); toast.error("Couldn't open this file."); });
  }

  async function setActive(active: boolean) {
    if (!data?.account) return;
    setBusy(true);
    try {
      await superAdminUpdate("users", Number(data.account.id), { active });
      toast.success(active ? "Account activated" : "Account deactivated");
      setReloadKey((k) => k + 1);
    } catch { toast.error("Couldn't change the account."); } finally { setBusy(false); }
  }

  async function deleteNgo() {
    if (!data?.account) return;
    const name = String(data.progress.organizationName ?? data.account.email);
    if (!window.confirm(`Delete the NGO "${name}" and its login account? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await superAdminDelete("users", Number(data.account.id));
      toast.success("NGO deleted");
      onBack();
    } catch (e) {
      const deps = (e as ApiConflictError).dependents;
      if (e instanceof ApiError && deps?.length) {
        const list = deps.map((d) => `${d.count} × ${d.table}`).join("\n");
        if (window.confirm(`This NGO has linked records that will be deleted too:\n\n${list}\n\nDelete everything?`)) {
          try { await superAdminDelete("users", Number(data.account.id), true); toast.success("NGO and linked records deleted"); onBack(); }
          catch { toast.error("Couldn't delete this NGO."); }
        }
      } else toast.error("Couldn't delete this NGO.");
    } finally { setBusy(false); }
  }

  async function setApplicationStatus(status: string) {
    const latest = data?.submissions[0];
    if (!latest) return;
    if (!window.confirm(`Change the application status to "${nice(status)}"? This skips the normal review emails.`)) return;
    try {
      await superAdminUpdate("ngo-applications", Number(latest.id), { status });
      toast.success("Status changed");
      setReview(null);
      setReloadKey((k) => k + 1);
    } catch { toast.error("Couldn't change the status."); }
  }

  if (failed) return (
    <div className="space-y-3">
      <BackBar onBack={onBack} t={t} />
      <p className={`text-sm ${t.muted}`}>Couldn&apos;t load this NGO. <button type="button" className="underline" onClick={() => setReloadKey((k) => k + 1)}>Try again</button></p>
    </div>
  );
  if (!data) return (
    <div className="space-y-3"><BackBar onBack={onBack} t={t} /><div className="flex justify-center p-10"><Loader2 className={`size-6 animate-spin ${t.dim}`} /></div></div>
  );

  const acc = data.account ?? {};
  const latest = data.submissions[0] ?? null;
  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "overview", label: "Overview" },
    { key: "documents", label: "Documents", count: data.documents.required ?? undefined },
    { key: "photos", label: "Photos" },
    { key: "representatives", label: "Representatives" },
    { key: "application", label: "Application", count: data.submissions.length },
    { key: "drives", label: data.driveDraft ? "Drives (+ draft)" : "Drives", count: data.drives.length },
    { key: "offers", label: "Drive offers", count: data.driveOffers.length },
    { key: "activity", label: "Past activity", count: data.activities.length },
    { key: "changes", label: "Profile changes", count: data.profileChanges.length },
  ];

  return (
    <div className="space-y-3">
      <BackBar onBack={onBack} t={t} />

      {/* Header */}
      <div className={`rounded-xl border p-4 ${t.card}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className={`truncate text-lg font-bold ${t.heading}`}>{txt(data.progress.organizationName ?? acc.fullName)}</h2>
            <p className={`text-xs ${t.muted}`}>
              {latest?.legalStructure ? nice(latest.legalStructure) : "Type not given"} · {txt(acc.email)} · {txt(acc.phone)}
              {acc.active === false && <span className="ml-2 font-semibold text-red-500">Inactive</span>}
              {acc.suspended === true && <span className="ml-2 font-semibold text-red-500">Suspended</span>}
            </p>
            <div className="mt-2"><NgoProgressBadge row={data.progress} isDark={isDark} /></div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {onOpenUser && (
              <button type="button" onClick={() => onOpenUser(userId)} className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${t.btn}`}>
                <UserRound className="size-3.5" /> Login account
              </button>
            )}
            {superAdmin && (
              <>
                <button type="button" disabled={!data.profile} onClick={() => setEditing(true)}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-40 ${t.btn}`}>
                  <Pencil className="size-3.5" /> Edit
                </button>
                <button type="button" disabled={busy} onClick={() => setActive(acc.active === false)}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-40 ${t.btn}`}>
                  <Power className="size-3.5" /> {acc.active === false ? "Activate" : "Deactivate"}
                </button>
                <button type="button" disabled={busy} onClick={deleteNgo}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 text-xs font-semibold text-red-500 disabled:opacity-40">
                  <Trash2 className="size-3.5" /> Delete NGO
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {tabs.map((x) => (
          <button key={x.key} type="button" onClick={() => setTab(x.key)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tab === x.key ? t.chipActive : t.chipInactive}`}>
            {x.label}{x.count != null ? ` (${x.count})` : ""}
          </button>
        ))}
      </div>

      {tab === "overview" && <Overview data={data} t={t} />}
      {needsReview && !appId && <Empty t={t} text="This NGO hasn't submitted the registration wizard yet, so there are no documents, photos or representatives to show." />}
      {needsReview && appId && reviewState === "loading" && <div className="flex justify-center p-8"><Loader2 className={`size-5 animate-spin ${t.dim}`} /></div>}
      {needsReview && appId && reviewState === "failed" && (
        <Empty t={t} text="Couldn't load the application files." action={<button type="button" className="underline" onClick={() => setReviewState("idle")}>Try again</button>} />
      )}
      {review && tab === "documents" && <Documents review={review} t={t} onOpen={openFile} />}
      {review && tab === "photos" && <Photos review={review} t={t} onOpen={openFile} />}
      {review && tab === "representatives" && <Representatives review={review} t={t} onOpen={openFile} />}
      {review && tab === "application" && (
        <Application data={data} review={review} t={t} superAdmin={superAdmin} onStatus={setApplicationStatus} />
      )}
      {tab === "drives" && data.driveDraft && (
        <div className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 text-xs ${t.card}`}>
          <DriveDraftBadge draft={data.driveDraft} isDark={isDark} />
          <div className={t.text}>
            <div className="font-semibold">Creating a drive{data.driveDraft.title ? `: ${data.driveDraft.title}` : ""}</div>
            <div className={t.dim}>{data.driveDraft.progress} · last saved {when(data.driveDraft.updatedAt)}</div>
          </div>
        </div>
      )}
      {tab === "drives" && <MiniTable t={t} rows={data.drives.map((d) => ({ ...d, lifecycle: driveLifecycle(d) }))} empty="No drives yet." cols={[
        ["title", "Drive"], ["lifecycle", "Progress"], ["quantityNeeded", "Needed"], ["quantityPledged", "Pledged"],
        ["quantityReceived", "Received"], ["city", "City"], ["createdAt", "Created", when]]} />}
      {tab === "offers" && <MiniTable t={t} rows={data.driveOffers} empty="No offers on this NGO's drives." cols={[
        ["driveTitle", "Drive"], ["donorName", "Donor"], ["status", "Status", nice], ["submittedAt", "Submitted", when]]} />}
      {tab === "activity" && <MiniTable t={t} rows={data.activities} empty="No past activity posted." cols={[
        ["title", "Activity"], ["activityDate", "Date"], ["status", "Status", nice], ["rejectionReason", "Rejection reason"], ["createdAt", "Posted", when]]} />}
      {tab === "changes" && <MiniTable t={t} rows={data.profileChanges} empty="No profile changes asked for." cols={[
        ["field", "Field"], ["oldValue", "Old"], ["newValue", "New"], ["status", "Status", nice], ["adminReason", "Admin note"], ["createdAt", "Asked", when]]} />}

      {editing && data.profile && (
        <EditProfile t={t} profile={data.profile} onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); setReloadKey((k) => k + 1); }} />
      )}
    </div>
  );
}

// ── Pieces ────────────────────────────────────────────────────────────────────

function BackBar({ onBack, t }: { onBack: () => void; t: SaTheme }) {
  return (
    <button type="button" onClick={onBack} className={`inline-flex items-center gap-1 text-xs font-semibold ${t.muted} hover:underline`}>
      <ArrowLeft className="size-3.5" /> All NGOs
    </button>
  );
}

function Empty({ t, text, action }: { t: SaTheme; text: string; action?: ReactNode }) {
  return <div className={`rounded-xl border p-6 text-sm ${t.card} ${t.muted}`}>{text} {action}</div>;
}

function Section({ title, t, children }: { title: string; t: SaTheme; children: ReactNode }) {
  return (
    <div className={`rounded-xl border p-4 ${t.card}`}>
      <h3 className={`mb-3 text-xs font-bold uppercase tracking-wider ${t.dim}`}>{title}</h3>
      {children}
    </div>
  );
}

function Fields({ t, items }: { t: SaTheme; items: [string, unknown][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className={`text-[10px] font-bold uppercase tracking-wider ${t.dim}`}>{k}</dt>
          <dd className={`break-words text-sm ${t.text}`}>{v == null || v === "" ? "—" : (v as ReactNode)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Overview({ data, t }: { data: NgoDetail; t: SaTheme }) {
  const a = data.submissions[0] ?? {};
  const p = data.profile ?? {};
  const acc = data.account ?? {};
  const slug = p.publicSlug ? String(p.publicSlug) : null;
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        <Section title="Organisation" t={t}>
          <Fields t={t} items={[
            ["Name", a.organizationName ?? p.organizationName ?? data.progress.organizationName],
            ["Legal type", a.legalStructure ? nice(a.legalStructure) : null],
            ["Registration number", a.registrationNumber],
            ["PAN", a.panNumber ?? p.panNumber],
            ["Year founded", a.yearOfEstablishment],
            ["Organisation phone", a.organizationPhone],
            ["Office address", a.registeredOfficeAddress],
            ["City", [p.city, p.state, p.country].filter(Boolean).join(", ") || null],
            ["Website", p.website ? <a href={String(p.website)} target="_blank" rel="noopener noreferrer" className="underline">{String(p.website)}</a> : null],
            ["Public page", slug ? <a href={`/ngos/${slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">/ngos/{slug} <ExternalLink className="size-3" /></a> : null],
          ]} />
          {a.aboutUs ? <p className={`mt-3 whitespace-pre-line text-sm ${t.muted}`}>{String(a.aboutUs)}</p> : null}
        </Section>
        <Section title="Login account" t={t}>
          <Fields t={t} items={[
            ["Name", acc.fullName], ["Email", acc.email], ["Phone", acc.phone], ["Joined", when(acc.createdAt)],
            ["Status", acc.active === false ? "Inactive" : acc.suspended ? `Suspended${acc.suspensionReason ? ` – ${acc.suspensionReason}` : ""}` : "Active"],
          ]} />
        </Section>
      </div>
      <Section title="Progress" t={t}>
        {data.timeline.length === 0 ? <p className={`text-sm ${t.muted}`}>Nothing yet.</p> : (
          <ol className="space-y-3">
            {data.timeline.map((e, i) => (
              <li key={i} className="flex gap-2">
                <span className={`mt-1 size-2 shrink-0 rounded-full ${i === data.timeline.length - 1 ? "bg-sky-400" : "bg-emerald-400"}`} />
                <div className="min-w-0">
                  <p className={`text-sm font-semibold ${t.text}`}>{e.label}</p>
                  <p className={`text-[11px] ${t.dim}`}>{when(e.at)}{e.applicationId ? ` · ${e.applicationId}` : ""}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </div>
  );
}

function FileRow({ file, label, t, onOpen }: { file: NgoReviewFile; label: string; t: SaTheme; onOpen: (f: NgoReviewFile) => void }) {
  return (
    <li className="flex items-center gap-2 py-1.5">
      <FileText className={`size-4 shrink-0 ${t.dim}`} />
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm font-semibold ${t.text}`}>{label}</p>
        <p className={`truncate text-[11px] ${t.dim}`} title={file.name}>{file.name}{file.mimeType ? ` · ${file.mimeType}` : ""}</p>
      </div>
      <button type="button" onClick={() => onOpen(file)} className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2 text-xs font-semibold ${t.btn}`}>
        View <ExternalLink className="size-3" />
      </button>
    </li>
  );
}

function Documents({ review, t, onOpen }: { review: NgoReviewDetail; t: SaTheme; onOpen: (f: NgoReviewFile) => void }) {
  const docs = review.files.filter((f) => f.kind === "document");
  const required = (review.requiredDocuments ?? []).map((k) => k.slice(10));
  const present = new Set(docs.map((f) => docId(f.field)).filter(Boolean));
  const missing = required.filter((id) => !present.has(id));
  const grouped = DOC_GROUPS.map((g) => ({ ...g, files: docs.filter((f) => g.ids.includes(docId(f.field) ?? "")) }));
  const known = new Set(DOC_GROUPS.flatMap((g) => g.ids));
  const other = docs.filter((f) => !known.has(docId(f.field) ?? "") && !f.field?.startsWith("representatives."));
  const idProofs = docs.filter((f) => f.field?.startsWith("representatives."));
  return (
    <div className="space-y-3">
      <div className={`rounded-xl border p-3 text-sm ${missing.length ? "border-red-500/40 bg-red-500/10" : "border-emerald-500/40 bg-emerald-500/10"}`}>
        {missing.length === 0
          ? <span className="font-semibold text-emerald-600">All {required.length} required documents are uploaded.</span>
          : <span className="font-semibold text-red-600">Missing {missing.length} of {required.length} required: {missing.map((id) => correctionFieldLabel(`documents.${id}`)).join(", ")}</span>}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {grouped.filter((g) => g.files.length > 0).map((g) => (
          <Section key={g.title} title={g.title} t={t}>
            <ul className={t.divide}>{g.files.map((f) => <FileRow key={f.id} file={f} t={t} onOpen={onOpen} label={correctionFieldLabel(f.field!)} />)}</ul>
          </Section>
        ))}
        {idProofs.length > 0 && (
          <Section title="Representative ID proofs" t={t}>
            <ul className={t.divide}>{idProofs.map((f) => <FileRow key={f.id} file={f} t={t} onOpen={onOpen} label={correctionFieldLabel(f.field!)} />)}</ul>
          </Section>
        )}
        {other.length > 0 && (
          <Section title="Other" t={t}>
            <ul className={t.divide}>{other.map((f) => <FileRow key={f.id} file={f} t={t} onOpen={onOpen} label={f.field ? correctionFieldLabel(f.field) : nice(f.type)} />)}</ul>
          </Section>
        )}
      </div>
      {docs.length === 0 && <Empty t={t} text="No documents uploaded." />}
    </div>
  );
}

function Photos({ review, t, onOpen }: { review: NgoReviewDetail; t: SaTheme; onOpen: (f: NgoReviewFile) => void }) {
  const photos = review.files.filter((f) => f.kind === "photo");
  if (photos.length === 0) return <Empty t={t} text="No photos uploaded." />;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {photos.map((f) => (
        <button key={f.id} type="button" onClick={() => onOpen(f)} className={`rounded-xl border p-3 text-left ${t.card} ${t.rowHover}`}>
          <p className={`truncate text-sm font-semibold ${t.text}`}>{f.field ? correctionFieldLabel(f.field) : nice(f.type)}</p>
          <p className={`truncate text-[11px] ${t.dim}`}>{f.name}</p>
          <p className={`mt-1 text-[11px] font-semibold ${f.moderationVerdict && f.moderationVerdict !== "APPROVED" && f.moderationVerdict !== "SAFE" ? "text-amber-500" : "text-emerald-500"}`}>
            {f.moderationVerdict ? `Check: ${nice(f.moderationVerdict)}` : "Not checked"}
          </p>
          <p className={`mt-1 inline-flex items-center gap-1 text-[11px] underline ${t.muted}`}>Open <ExternalLink className="size-3" /></p>
        </button>
      ))}
    </div>
  );
}

function Representatives({ review, t, onOpen }: { review: NgoReviewDetail; t: SaTheme; onOpen: (f: NgoReviewFile) => void }) {
  const reps = review.representatives ?? [];
  const a = review.application as unknown as Row;
  if (reps.length === 0) {
    return (
      <Section title="Representative" t={t}>
        <Fields t={t} items={[["Name", a.representativeName], ["Designation", a.designation], ["Mobile", a.mobileNumber], ["Email", a.officialEmail]]} />
      </Section>
    );
  }
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {reps.map((r) => {
        const proof = review.files.find((f) => f.id === r.idProofFileId);
        return (
          <Section key={r.position} title={`Representative ${r.position + 1}`} t={t}>
            <Fields t={t} items={[
              ["Name", r.fullName], ["Designation", r.designation], ["Mobile", r.mobileNumber],
              ["Email", <span key="e" className="inline-flex items-center gap-1">{r.email}
                {r.emailVerified ? <Check className="size-3.5 text-emerald-500" aria-label="verified" /> : <X className="size-3.5 text-red-500" aria-label="not verified" />}</span>],
              ["PAN", r.panNumber ? `${r.panNumber}${r.panValidFormat === false ? " (invalid format)" : ""}` : null],
              ["ID proof", proof ? <button key="p" type="button" onClick={() => onOpen(proof)} className="inline-flex items-center gap-1 underline">View <ExternalLink className="size-3" /></button> : "Not uploaded"],
            ]} />
          </Section>
        );
      })}
    </div>
  );
}

function Application({ data, review, t, superAdmin, onStatus }: {
  data: NgoDetail; review: NgoReviewDetail; t: SaTheme; superAdmin: boolean; onStatus: (s: string) => void;
}) {
  const a = (data.submissions[0] ?? {}) as Row;
  return (
    <div className="space-y-3">
      <Section title="Latest application" t={t}>
        <Fields t={t} items={[
          ["Application", a.applicationId],
          ["Status", superAdmin ? (
            <select key="s" value={String(a.status ?? "")} onChange={(e) => onStatus(e.target.value)}
              className={`h-7 rounded-lg border px-2 text-xs ${t.input}`} aria-label="Application status">
              {APPLICATION_STATUS.map((s) => <option key={s} value={s}>{nice(s)}</option>)}
            </select>
          ) : nice(a.status)],
          ["Submitted", when(a.submittedAt)], ["Email verified", when(a.verifiedAt)], ["Reviewed", when(a.reviewedAt)],
          ["Correction round", a.correctionRound],
          ["AI screening", a.aiScreeningVerdict ? nice(a.aiScreeningVerdict) : null], ["AI notes", a.aiScreeningNotes],
          ["Rejection reason", a.rejectionReason], ["Information asked for", a.needsInformationDetails],
        ]} />
      </Section>
      {review.decisions.length > 0 && (
        <Section title="Review history" t={t}>
          <ul className={`space-y-2 text-sm ${t.text}`}>
            {review.decisions.map((d) => (
              <li key={d.id}><span className="font-semibold">{nice(d.fromStatus)} → {nice(d.toStatus)}</span>
                <span className={`text-[11px] ${t.dim}`}> · {d.changedByEmail} · {when(d.changedAt)}</span>
                {d.note ? <p className={`text-xs ${t.muted}`}>{d.note}</p> : null}</li>
            ))}
          </ul>
        </Section>
      )}
      {(review.correctionHistory?.length ?? 0) > 0 && (
        <Section title="Corrections asked for" t={t}>
          <ul className={`space-y-2 text-sm ${t.text}`}>
            {review.correctionHistory!.map((r) => (
              <li key={r.roundNumber}>
                <span className="font-semibold">Round {r.roundNumber}</span>
                {(r.flaggedItems?.length ?? 0) > 0 && <ul className="mt-1 list-disc pl-5 text-xs">{r.flaggedItems!.map((i) => <li key={i.field}><span className="font-semibold">{correctionFieldLabel(i.field)}</span>: {i.note}</li>)}</ul>}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {data.submissions.length > 1 && (
        <MiniTable t={t} rows={data.submissions} empty="" cols={[
          ["applicationId", "All submissions"], ["status", "Status", nice], ["submittedAt", "Submitted", when], ["reviewedAt", "Reviewed", when]]} />
      )}
    </div>
  );
}

const LIFECYCLE: [string, string][] = [
  ["submittedAt", "Submitted"], ["liveAt", "Live"], ["collectionCompletedAt", "Collection complete"],
  ["proofSubmittedAt", "Proof submitted"], ["fulfilledAt", "Fulfilled"],
];

/** "Live · 2/5" from the drive's timestamps; cancelled / rejected / changes requested are named as such. */
function driveLifecycle(d: Row): string {
  const st = String(d.status ?? "");
  if (["CANCELLED", "REJECTED", "CHANGES_REQUESTED"].includes(st)) return nice(st);
  let reached = 0;
  LIFECYCLE.forEach(([k], i) => { if (d[k]) reached = i + 1; });
  if (st === "CLOSED" || d.closedAt) return `Closed · ${Math.max(reached, 1)}/5`;
  if (st === "PENDING_REVIEW") return "Awaiting review · 1/5";
  return reached ? `${LIFECYCLE[reached - 1][1]} · ${reached}/5` : nice(st || "Draft");
}

function MiniTable({ t, rows, cols, empty }: { t: SaTheme; rows: Row[]; empty: string; cols: [string, string, ((v: unknown) => string)?][] }) {
  if (rows.length === 0) return <Empty t={t} text={empty} />;
  const th = `px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider ${t.dim}`;
  return (
    <div className={`max-h-[calc(100dvh-20rem)] overflow-y-auto overflow-x-hidden rounded-xl border ${t.card}`}>
      <table className="w-full table-fixed text-xs">
        <thead className={`sticky top-0 ${t.tableHead}`}><tr>{cols.map(([k, l]) => <th key={k} className={th}>{l}</th>)}</tr></thead>
        <tbody className={t.divide}>
          {rows.map((r, i) => (
            <tr key={String(r.id ?? i)}>
              {cols.map(([k, , f]) => {
                const v = f ? f(r[k]) : txt(r[k]);
                return <td key={k} className={`truncate px-3 py-2 ${t.text}`} title={v}>{v}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EditProfile({ t, profile, onClose, onSaved }: { t: SaTheme; profile: Row; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    organizationName: txt(profile.organizationName) === "—" ? "" : String(profile.organizationName),
    city: profile.city ? String(profile.city) : "",
    state: profile.state ? String(profile.state) : "",
    website: profile.website ? String(profile.website) : "",
  });
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try { await superAdminUpdate("ngo-profiles", Number(profile.id), form); toast.success("Saved"); onSaved(); }
    catch { toast.error("Couldn't save."); } finally { setSaving(false); }
  }
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className={`w-full max-w-md rounded-xl border p-4 ${t.card}`} onClick={(e) => e.stopPropagation()}>
        <h3 className={`mb-3 text-sm font-bold ${t.heading}`}>Edit NGO profile</h3>
        {(["organizationName", "city", "state", "website"] as const).map((k) => (
          <label key={k} className="mb-2 block">
            <span className={`text-[10px] font-bold uppercase tracking-wider ${t.dim}`}>{{ organizationName: "Name", city: "City", state: "State", website: "Website" }[k]}</span>
            <input value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
              className={`mt-0.5 h-8 w-full rounded-lg border px-2 text-sm ${t.input}`} />
          </label>
        ))}
        <p className={`mb-3 text-[11px] ${t.dim}`}>Registration details (legal type, registration number, PAN) come from the application and are changed through Profile changes or the Application tab.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={`h-8 rounded-lg border px-3 text-xs font-semibold ${t.btn}`}>Cancel</button>
          <button type="button" disabled={saving} onClick={save} className={`h-8 rounded-lg border px-3 text-xs font-semibold ${t.btnAccent}`}>{saving ? "Saving…" : "Save"}</button>
        </div>
      </div>
    </div>
  );
}
