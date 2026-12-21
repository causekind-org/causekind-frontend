"use client";

import { SaLoadError } from "./SaLoadError";
import { ListingDetailModal } from "@/components/super-admin/ListingDetailModal";
import { RequestDetailModal } from "@/components/super-admin/RequestDetailModal";
import { serverDate } from "@/lib/serverTime";
import { useCallback, useEffect, useState } from "react";
import {
  superAdminApplyRestriction,
  superAdminReveal,
  superAdminRestrictionMeta,
  superAdminRestrictions,
  superAdminRevokeRestriction,
  superAdminVerifyPhone,
  superAdminUserProfile,
  superAdminUserRecords,
  superAdminUserTimeline,
  type SaPage,
  type SaRecordSummary,
  type SaRecordType,
  type SaRestriction,
  type SaRestrictionMeta,
  type SaRestrictionScope,
  type SaRestrictionType,
  type SaRevealField,
  type SaTimelineEvent,
  type SaTimelinePage,
  type SaUserProfile,
} from "@/lib/api";
import { toast } from "@/lib/toast";
import { saTheme, type SaTheme } from "@/components/super-admin/saTheme";
import { SaPagination } from "@/components/super-admin/SaPagination";
import { ArrowLeft, Eye, Loader2, ShieldAlert, Lock } from "lucide-react";
import { UserDetailSections, UserDocumentsTab } from "./User360Documents";
import { getNgoRegistration, type NgoRegistrationRow } from "@/lib/api";
import { NgoProgressBadge } from "@/components/ngo/NgoRegistrationsPanel";
import { Dropdown } from "@/components/ui/glide-select";

/** NGO sign-up progress under the name in the identity card. */
function NgoProgressLine({ userId, isDark }: { userId: number; isDark: boolean }) {
  const [row, setRow] = useState<NgoRegistrationRow | null>(null);
  useEffect(() => {
    let live = true;
    getNgoRegistration("super-admin", userId).then((r) => { if (live) setRow(r); }).catch(() => {});
    return () => { live = false; };
  }, [userId]);
  if (!row) return null;
  return <div className="mt-2"><NgoProgressBadge row={row} isDark={isDark} /></div>;
}

type Tab = "identity" | "documents" | "timeline" | "records" | "restrictions";

const RECORD_TABS: { key: SaRecordType; label: string }[] = [
  { key: "REQUEST", label: "Requests" },
  { key: "LISTING", label: "Listings" },
  { key: "OFFER", label: "Offers made" },
  { key: "OFFER_RECEIVED", label: "Offers received" },
  { key: "MATCH", label: "Matches" },
  { key: "NGO_DRIVE_OFFER", label: "Drive offers made" },
];

/** Extra record types for NGO accounts (NGO_PARTNER). */
const NGO_RECORD_TABS: { key: SaRecordType; label: string }[] = [
  { key: "NGO_DRIVE", label: "NGO drives" },
  { key: "NGO_ACTIVITY", label: "Past activity" },
  { key: "NGO_PROFILE_CHANGE", label: "Profile changes" },
];

/**
 * User 360 — everything known about one account, on one screen.
 *
 * <p>Identity, Timeline and Records are read-only. Restrictions (Phase 4) is the
 * first tab here that changes anything: granular, reversible controls short of
 * suspension, each of which the backend actually enforces at the point the
 * action happens.
 *
 * <p>Cases and Actions remain locked rather than hidden, so the shape of the
 * finished console stays visible and nobody goes looking for a screen that is
 * simply not built yet.
 */
export function User360Panel({
  userId,
  onBack,
  isDark,
}: {
  userId: number;
  onBack: () => void;
  isDark: boolean;
}) {
  const t = saTheme(isDark);
  const [tab, setTab] = useState<Tab>("identity");
  const [profile, setProfile] = useState<SaUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  // A failed load used to fall through to "User not found."
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    setFailed(false);
    superAdminUserProfile(userId)
      .then(setProfile)
      .catch(() => { setFailed(true); toast.error("Couldn't load this user."); })
      .finally(() => setLoading(false));
  }, [userId, reloadKey]);

  const backBtn = (
    <button
      onClick={onBack}
      className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${t.btn}`}
    >
      <ArrowLeft className="size-3.5" /> Back to directory
    </button>
  );

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className={`size-8 animate-spin ${t.dim}`} />
      </div>
    );
  }

  if (!profile && failed) {
    return (
      <div className="space-y-4">
        {backBtn}
        <SaLoadError what="this user" onRetry={() => setReloadKey((k) => k + 1)} />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="space-y-4">
        {backBtn}
        <p className={`py-10 text-center text-sm ${t.muted}`}>User not found.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {backBtn}
      <IdentityHeader profile={profile} t={t} isDark={isDark} />

      <div className={`flex flex-wrap gap-1 border-b ${t.cardFlat}`}>
        <TabButton active={tab === "identity"} onClick={() => setTab("identity")} t={t}>Overview</TabButton>
        <TabButton active={tab === "documents"} onClick={() => setTab("documents")} t={t}>Documents</TabButton>
        <TabButton active={tab === "timeline"} onClick={() => setTab("timeline")} t={t}>Timeline</TabButton>
        <TabButton active={tab === "records"} onClick={() => setTab("records")} t={t}>Records</TabButton>
        <TabButton active={tab === "restrictions"} onClick={() => setTab("restrictions")} t={t}>Restrictions</TabButton>
      </div>

      {tab === "identity" && <IdentityTab profile={profile} t={t} onChanged={() => setReloadKey((k) => k + 1)} />}
      {tab === "documents" && <UserDocumentsTab userId={userId} t={t} />}
      {tab === "timeline" && <TimelineTab userId={userId} t={t} isDark={isDark} />}
      {tab === "records" && <RecordsTab userId={userId} t={t} isDark={isDark} isNgo={profile?.role === "NGO_PARTNER"} />}
      {tab === "restrictions" && <RestrictionsTab userId={userId} t={t} />}
    </div>
  );
}

// ── Restrictions (Phase 4) ────────────────────────────────────────────────────

/**
 * Granular, reversible controls short of suspension.
 *
 * <p>Renders `inForce`, never `status`. A row keeps status ACTIVE after its
 * expiry passes — expiry is computed from the timestamp rather than swept by a
 * job — so showing the raw status would present a lapsed restriction as live.
 *
 * <p>The type list comes from the server rather than being hard-coded here. A
 * copy of the enum in the frontend is a copy that drifts, and the labels
 * describe what each one actually blocks, which is not derivable from the name.
 */
function RestrictionsTab({ userId, t }: { userId: number; t: SaTheme }) {
  const [rows, setRows] = useState<SaRestriction[] | null>(null);
  const [meta, setMeta] = useState<SaRestrictionMeta | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    superAdminRestrictions(userId)
      .then(setRows)
      .catch(() => { setRows([]); toast.error("Couldn't load restrictions."); });
  }, [userId]);

  useEffect(load, [load]);
  useEffect(() => {
    superAdminRestrictionMeta().then(setMeta).catch(() => setMeta(null));
  }, []);

  const inForce = (rows ?? []).filter((r) => r.inForce);
  const past = (rows ?? []).filter((r) => !r.inForce);

  async function revoke(r: SaRestriction) {
    const reason = window.prompt("Why is this being lifted? (required)");
    if (!reason || !reason.trim()) return;
    setBusy(true);
    try {
      await superAdminRevokeRestriction(r.id, reason.trim());
      load();
      toast.success("Restriction lifted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  if (rows === null) {
    return <div className="flex justify-center py-10"><Loader2 className={`size-6 animate-spin ${t.dim}`} /></div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`text-xs ${t.muted}`}>
          Controls short of suspension. The user is told the reason, so write it for them.
        </p>
        {!adding && (
          <button
            disabled={busy || !meta}
            onClick={() => setAdding(true)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${t.btn}`}
          >
            Add restriction
          </button>
        )}
      </div>

      {adding && meta && (
        <AddRestrictionForm
          t={t}
          meta={meta}
          busy={busy}
          onCancel={() => setAdding(false)}
          onSubmit={async (body) => {
            setBusy(true);
            try {
              await superAdminApplyRestriction(userId, body);
              setAdding(false);
              load();
              toast.success("Restriction applied");
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "That didn't work.");
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      <section>
        <h3 className={`mb-2 text-sm font-bold ${t.heading}`}>In force</h3>
        {inForce.length === 0 ? (
          <p className={`text-xs ${t.muted}`}>Nothing currently restricted.</p>
        ) : (
          <ul className="space-y-2">
            {inForce.map((r) => (
              <li key={r.id} className={`rounded-xl border p-3 ${t.dangerPanel}`}>
                <RestrictionBody r={r} t={t} meta={meta} />
                <button
                  disabled={busy}
                  onClick={() => revoke(r)}
                  className={`mt-2 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${t.btn}`}
                >
                  Lift
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section>
          <h3 className={`mb-2 text-sm font-bold ${t.heading}`}>Lifted or expired</h3>
          <ul className="space-y-2">
            {past.map((r) => (
              <li key={r.id} className={`rounded-xl border p-3 ${t.card}`}>
                <RestrictionBody r={r} t={t} meta={meta} />
                {r.revokedBy && (
                  <p className={`mt-1 text-[11px] ${t.dim}`}>
                    Lifted by {r.revokedBy}
                    {r.revocationReason && ` — ${r.revocationReason}`}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function RestrictionBody({ r, t, meta }: { r: SaRestriction; t: SaTheme; meta: SaRestrictionMeta | null }) {
  const label = meta?.types.find((x) => x.name === r.type)?.label ?? r.type.replace(/_/g, " ");
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className={`text-sm font-semibold ${t.heading}`}>
          {label}
          {r.scopeType !== "PLATFORM" && (
            <span className={`font-normal ${t.muted}`}>
              {" "}· {r.scopeType.toLowerCase()} #{r.scopeId}
            </span>
          )}
        </p>
        <span className={`text-[11px] ${t.dim}`}>
          {r.expiresAt ? `until ${serverDate(r.expiresAt).toLocaleString("en-GB")}` : "no end date"}
        </span>
      </div>
      <p className={`mt-0.5 text-xs ${t.text}`}>{r.reason}</p>
      {r.internalNote && <p className={`mt-1 text-[11px] italic ${t.muted}`}>Internal: {r.internalNote}</p>}
      <p className={`mt-1 text-[11px] ${t.dim}`}>
        by {r.createdBy} · {serverDate(r.createdAt).toLocaleString("en-GB")}
      </p>
    </>
  );
}

function AddRestrictionForm({
  t, meta, busy, onCancel, onSubmit,
}: {
  t: SaTheme;
  meta: SaRestrictionMeta;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (body: {
    type: SaRestrictionType; scopeType?: SaRestrictionScope; scopeId?: number;
    reason: string; internalNote?: string; expiresAt?: string;
  }) => void;
}) {
  const [type, setType] = useState<SaRestrictionType>(meta.types[0].name);
  const [scopeType, setScopeType] = useState<SaRestrictionScope>("PLATFORM");
  const [scopeId, setScopeId] = useState("");
  const [reason, setReason] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  const blocks = meta.types.find((x) => x.name === type)?.blocks;
  const needsScopeId = scopeType !== "PLATFORM";
  const canSend = reason.trim() !== "" && (!needsScopeId || scopeId.trim() !== "");

  return (
    <div className={`rounded-xl border p-3 ${t.card}`}>
      <label className={`mb-1 block text-[11px] font-semibold uppercase tracking-wide ${t.dim}`}>
        What to block
      </label>
      <Dropdown
        value={type}
        onChange={(e) => setType(e.target.value as SaRestrictionType)}
        className={`w-full rounded-lg border px-2.5 py-1.5 text-xs ${t.input}`}
      >
        {meta.types.map((o) => <option key={o.name} value={o.name}>{o.label}</option>)}
      </Dropdown>
      {/* What the type actually prevents, from the server. Names like
          CALL_REQUEST do not say whether they block making or receiving. */}
      {blocks && <p className={`mt-1 text-[11px] ${t.muted}`}>{blocks}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className={`text-[11px] ${t.muted}`}>Applies to</label>
        <Dropdown
          value={scopeType}
          onChange={(e) => setScopeType(e.target.value as SaRestrictionScope)}
          className={`rounded-lg border px-2 py-1.5 text-xs ${t.input}`}
        >
          <option value="PLATFORM">Everywhere</option>
          {meta.scopes.filter((s) => s !== "PLATFORM").map((s) => (
            <option key={s} value={s}>One {s.toLowerCase()}</option>
          ))}
        </Dropdown>
        {needsScopeId && (
          <input
            value={scopeId}
            onChange={(e) => setScopeId(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder={`${scopeType.toLowerCase()} id`}
            inputMode="numeric"
            className={`w-28 rounded-lg border px-2 py-1.5 text-xs ${t.input} ${t.placeholder}`}
          />
        )}
      </div>

      <label className={`mb-1 mt-3 block text-[11px] font-semibold uppercase tracking-wide ${t.dim}`}>
        Reason — the user sees this
      </label>
      <textarea
        rows={2}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Why this is being applied, written for the person it affects"
        className={`w-full rounded-lg border p-2.5 text-sm ${t.input} ${t.placeholder}`}
      />

      <label className={`mb-1 mt-2 block text-[11px] font-semibold uppercase tracking-wide ${t.dim}`}>
        Internal note — the user never sees this
      </label>
      <textarea
        rows={2}
        value={internalNote}
        onChange={(e) => setInternalNote(e.target.value)}
        placeholder="Context for colleagues"
        className={`w-full rounded-lg border p-2.5 text-sm ${t.input} ${t.placeholder}`}
      />

      <label className={`mt-3 flex flex-wrap items-center gap-1.5 text-[11px] ${t.muted}`}>
        Until
        <input
          type="datetime-local"
          value={expiresAt}
          onChange={(e) => setExpiresAt(e.target.value)}
          className={`rounded-lg border px-2 py-1 text-xs ${t.input}`}
        />
        <span className={t.dim}>leave empty to keep it until lifted</span>
      </label>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          disabled={busy || !canSend}
          onClick={() => onSubmit({
            type,
            scopeType,
            scopeId: needsScopeId ? Number(scopeId) : undefined,
            reason: reason.trim(),
            internalNote: internalNote.trim() === "" ? undefined : internalNote.trim(),
            expiresAt: expiresAt === "" ? undefined : expiresAt,
          })}
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${t.btnAccent}`}
        >
          Apply restriction
        </button>
        <button
          disabled={busy}
          onClick={onCancel}
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${t.btn}`}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// ── Header ────────────────────────────────────────────────────────────────────

function IdentityHeader({ profile, t, isDark = true }: { profile: SaUserProfile; t: SaTheme; isDark?: boolean }) {
  const s = profile.accountState;
  const pill = "rounded-full border px-2.5 py-0.5 text-[10px] font-bold";
  return (
    <div className={`rounded-xl border p-4 ${t.card}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={`text-lg font-bold ${t.heading}`}>{profile.fullName}</h2>
          <p className={`text-xs ${t.muted}`}>
            #{profile.id} · {profile.role ?? "—"} · {profile.city ?? "no city"}
            {profile.registeredAt && ` · joined ${serverDate(profile.registeredAt).toLocaleDateString("en-GB")}`}
          </p>
          <p className={`mt-1 text-xs ${t.text}`}>
            {profile.email ?? "no email"} · {profile.phone ?? "no phone"}
          </p>
          {profile.role === "NGO_PARTNER" && <NgoProgressLine userId={profile.id} isDark={isDark} />}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {s.suspended && (
            <span className={`${pill} inline-flex items-center gap-1 ${t.badgeDanger}`}>
              <ShieldAlert className="size-3" /> Suspended
            </span>
          )}
          {!s.active && !s.suspended && <span className={`${pill} ${t.badge}`}>Inactive</span>}
          {s.lockoutUntil && new Date(s.lockoutUntil) > new Date() && (
            <span className={`${pill} inline-flex items-center gap-1 ${t.badge}`}>
              <Lock className="size-3" /> Locked out
            </span>
          )}
          {!s.suspended && s.active && <span className={`${pill} ${t.badgeOk}`}>Active</span>}
        </div>
      </div>

      <div className={`mt-3 grid grid-cols-3 gap-2 border-t pt-3 sm:grid-cols-5 ${t.cardFlat}`}>
        {Object.entries(profile.counts).map(([key, value]) => (
          <div key={key}>
            <p className={`text-lg font-bold tabular-nums ${t.heading}`}>{value}</p>
            <p className={`text-[11px] capitalize ${t.muted}`}>{key.replace(/([A-Z])/g, " $1").toLowerCase()}</p>
          </div>
        ))}
      </div>

      {s.suspended && (
        <div className={`mt-3 rounded-lg border p-3 text-xs ${t.dangerPanel}`}>
          <p className="font-semibold">{s.suspensionReason ?? "No reason recorded"}</p>
          <p className={`mt-1 ${t.muted}`}>
            By {s.suspendedByEmail ?? "unknown"}
            {s.suspendedAt && ` on ${serverDate(s.suspendedAt).toLocaleString("en-GB")}`}
            {s.suspendedUntil
              ? ` · until ${new Date(s.suspendedUntil).toLocaleString("en-GB")}`
              : " · no end date"}
          </p>
        </div>
      )}
    </div>
  );
}

// ── Identity tab ──────────────────────────────────────────────────────────────

function IdentityTab({ profile, t, onChanged }: { profile: SaUserProfile; t: SaTheme; onChanged: () => void }) {
  const s = profile.accountState;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`rounded-xl border p-4 ${t.card}`}>
        <h3 className={`mb-3 text-sm font-bold ${t.heading}`}>Contact</h3>
        <Field label="Email" value={profile.email} t={t} />
        <Field label="Phone" value={profile.phone} t={t} />
        {profile.phoneVerified !== undefined && (
          <PhoneVerifiedRow userId={profile.id} verified={profile.phoneVerified} t={t} onChanged={onChanged} />
        )}
        <Field
          label="Registered"
          value={profile.registeredAt ? serverDate(profile.registeredAt).toLocaleString("en-GB") : null}
          t={t}
        />
      </section>

      <PanRevealCard userId={profile.id} t={t} panOnFile={profile.panOnFile} panPhotoOnFile={profile.panPhotoOnFile} />

      <section className={`rounded-xl border p-4 ${t.card}`}>
        <h3 className={`mb-3 text-sm font-bold ${t.heading}`}>Account state</h3>
        <Field label="Active" value={s.active ? "Yes" : "No"} t={t} />
        <Field label="Suspended" value={s.suspended ? "Yes" : "No"} t={t} />
        <Field label="Failed logins" value={String(s.failedLoginAttempts)} t={t} />
        <Field
          label="Lockout until"
          value={s.lockoutUntil ? new Date(s.lockoutUntil).toLocaleString("en-GB") : "—"}
          t={t}
        />
        <Field label="Token version" value={String(s.tokenVersion)} t={t} />
      </section>

      <div className="md:col-span-2">
        <h3 className={`mb-2 mt-2 text-xs font-bold uppercase tracking-wider ${t.dim}`}>All stored details</h3>
      </div>
      <UserDetailSections userId={profile.id} t={t} />
    </div>
  );
}

/** Someone without WhatsApp contacts support; the team checks who they are, then marks the number here. */
function PhoneVerifiedRow({ userId, verified, t, onChanged }: { userId: number; verified: boolean; t: SaTheme; onChanged: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  async function mark() {
    setBusy(true);
    try {
      await superAdminVerifyPhone(userId);
      toast.success("Phone marked as verified");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't mark the phone as verified");
      setBusy(false);
      setAsking(false);
    }
  }

  const btn = `rounded-lg border px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50`;
  return (
    <div>
      <Field label="Phone verified" value={verified ? "Yes" : "No"} t={t} />
      {!verified && (asking ? (
        <div className="mb-2 space-y-2">
          <p className={`text-xs ${t.muted}`}>Only after you have confirmed that this person owns the number. WhatsApp chats from it will use this account.</p>
          <div className="flex gap-2">
            <button type="button" onClick={mark} disabled={busy} className={`${btn} ${t.btnAccent}`}>{busy ? "Saving..." : "Yes, mark as verified"}</button>
            <button type="button" onClick={() => setAsking(false)} disabled={busy} className={`${btn} ${t.btn}`}>Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className={`mb-2 ${btn} ${t.btn}`}>Mark phone as verified</button>
      ))}
    </div>
  );
}

/**
 * PAN is never returned as part of the profile — it's per-donation, gated
 * behind the same justification-required reveal used elsewhere in Governance
 * (see GovernancePanel). This is the same mechanism, just pre-scoped to this
 * user so an agent doesn't have to leave the page and re-type the id.
 */
function PanRevealCard({ userId, t, panOnFile, panPhotoOnFile }: {
  userId: number; t: SaTheme; panOnFile?: boolean; panPhotoOnFile?: boolean;
}) {
  // Undefined = backend didn't say (older build): offer both, as before.
  const hasNumber = panOnFile !== false;
  const hasPhoto = panPhotoOnFile !== false;
  const [field, setField] = useState<Extract<SaRevealField, "PAN" | "PAN_PHOTO">>(hasNumber ? "PAN" : "PAN_PHOTO");
  const [justification, setJustification] = useState("");
  const [revealing, setRevealing] = useState(false);
  const [revealed, setRevealed] = useState<{ field: string; value: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onReveal() {
    if (!justification.trim()) return;
    setRevealing(true);
    setError(null);
    setRevealed(null);
    try {
      setRevealed(await superAdminReveal({ targetUserId: userId, field, justification: justification.trim() }));
      setJustification("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The reveal was refused.");
    } finally {
      setRevealing(false);
    }
  }

  if (!hasNumber && !hasPhoto) {
    return (
      <section className={`rounded-xl border p-4 ${t.card}`}>
        <h3 className={`mb-3 text-sm font-bold ${t.heading}`}>PAN</h3>
        <p className={`text-sm font-semibold ${t.heading}`}>PAN not given</p>
        <p className={`mt-1 text-xs ${t.muted}`}>
          This user hasn&apos;t entered a PAN on any donation, so there is nothing to reveal.
        </p>
      </section>
    );
  }

  return (
    <section className={`rounded-xl border p-4 ${t.card}`}>
      <h3 className={`mb-3 text-sm font-bold ${t.heading}`}>PAN</h3>
      <p className={`mb-2 text-xs ${t.muted}`}>
        Captured on this user&apos;s most recent trust donation. Government ID — requires a stated
        reason, and every read is logged (see Governance).
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Dropdown
          value={field}
          onChange={(e) => setField(e.target.value as "PAN" | "PAN_PHOTO")}
          className={`rounded-lg border px-2.5 py-1.5 text-xs ${t.input}`}
        >
          {hasNumber && <option value="PAN">PAN number</option>}
          {hasPhoto && <option value="PAN_PHOTO">PAN photo</option>}
        </Dropdown>
      </div>

      <textarea
        value={justification}
        onChange={(e) => setJustification(e.target.value)}
        rows={2}
        placeholder="Why do you need this? Recorded against your name, permanently."
        className={`mt-2 w-full rounded-lg border px-2.5 py-2 text-xs ${t.input} ${t.placeholder}`}
      />

      {error && <div className={`mt-2 rounded-lg border p-2.5 text-xs ${t.dangerPanel}`}>{error}</div>}

      <button
        type="button"
        onClick={onReveal}
        disabled={revealing || !justification.trim()}
        className={`mt-2 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${t.btn} disabled:opacity-40 disabled:pointer-events-none`}
      >
        {revealing ? <Loader2 className="size-3.5 animate-spin" /> : <Eye className="size-3.5" />}
        Reveal
      </button>

      {revealed && (
        <div className={`mt-3 rounded-lg border p-3 ${t.dangerPanel}`}>
          {revealed.field === "PAN_PHOTO" ? (
            // eslint-disable-next-line @next/next/no-img-element -- a
            // short-lived signed URL from the backend, not a static asset.
            <img src={revealed.value} alt="PAN card" className="max-h-56 rounded-lg" />
          ) : (
            <p className="break-all font-mono text-sm">{revealed.value}</p>
          )}
          <button type="button" onClick={() => setRevealed(null)} className="mt-1.5 text-[11px] underline opacity-80">
            Hide it
          </button>
        </div>
      )}
    </section>
  );
}

function Field({ label, value, t }: { label: string; value: string | null; t: SaTheme }) {
  return (
    <div className={`flex justify-between gap-3 border-b py-1.5 last:border-0 ${t.cardFlat}`}>
      <span className={`text-xs ${t.muted}`}>{label}</span>
      <span className={`text-xs font-semibold ${t.text}`}>{value ?? "—"}</span>
    </div>
  );
}

// ── Timeline tab ──────────────────────────────────────────────────────────────

function TimelineTab({ userId, t, isDark }: { userId: number; t: SaTheme; isDark: boolean }) {
  const [data, setData] = useState<SaTimelinePage | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    superAdminUserTimeline(userId, { categories, page, size: 50 })
      .then(setData)
      .catch(() => { setFailed(true); toast.error("Couldn't load the timeline."); })
      .finally(() => setLoading(false));
  }, [userId, categories, page]);

  useEffect(load, [load]);

  function toggle(category: string) {
    setPage(0);
    setCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]
    );
  }

  return (
    <div className="space-y-3">
      {/* Offered from availableCategories, which the backend computes before
          filtering — so narrowing can never empty the filter row itself. */}
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search this page of events (title, detail, who)"
        className={`w-full rounded-lg border px-3 py-2 text-xs ${t.input} ${t.placeholder}`}
      />
      <div className="flex flex-wrap gap-1.5">
        {(data?.availableCategories ?? []).map((c) => (
          <button
            key={c}
            onClick={() => toggle(c)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              categories.includes(c) ? t.chipActive : t.chipInactive
            }`}
          >
            {c}
          </button>
        ))}
        {categories.length > 0 && (
          <button
            onClick={() => { setCategories([]); setPage(0); }}
            className={`px-2 py-1 text-[11px] underline ${t.muted}`}
          >
            Clear
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className={`size-6 animate-spin ${t.dim}`} />
        </div>
      ) : failed ? (
        <SaLoadError what="the timeline" onRetry={load} />
      ) : !data || data.events.items.length === 0 ? (
        <p className={`py-10 text-center text-sm ${t.muted}`}>
          Nothing on this timeline{categories.length > 0 ? " for the selected categories" : ""}.
        </p>
      ) : (
        <TimelineDays events={data.events.items} q={q} t={t} />
      )}

      <SaPagination page={data?.events ?? null} onPageChange={setPage} label="events" isDark={isDark} />
    </div>
  );
}

/** Events grouped under a date heading, on a vertical line. */
function TimelineDays({ events, q, t }: { events: SaTimelineEvent[]; q: string; t: SaTheme }) {
  const needle = q.trim().toLowerCase();
  const list = needle
    ? events.filter((e) => `${e.title} ${e.detail ?? ""} ${e.actor ?? ""} ${e.category}`.toLowerCase().includes(needle))
    : events;
  if (list.length === 0) return <p className={`py-8 text-center text-sm ${t.muted}`}>No events match.</p>;
  const days: [string, SaTimelineEvent[]][] = [];
  list.forEach((e) => {
    const d = new Date(e.at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    const last = days[days.length - 1];
    if (last && last[0] === d) last[1].push(e); else days.push([d, [e]]);
  });
  return (
    <div className="space-y-4">
      {days.map(([day, evs]) => (
        <div key={day}>
          <p className={`mb-2 text-xs font-bold uppercase tracking-wider ${t.dim}`}>{day} · {evs.length}</p>
          <ol className={`ml-2 space-y-2 border-l-2 pl-4 ${t.cardFlat}`}>
            {evs.map((e, i) => <TimelineRow key={`${e.at}-${e.type}-${i}`} event={e} t={t} />)}
          </ol>
        </div>
      ))}
    </div>
  );
}

function TimelineRow({ event, t }: { event: SaTimelineEvent; t: SaTheme }) {
  // An admin action is the one category where "who" matters as much as "what".
  const isAdminAction = event.category === "ADMIN";
  return (
    <li className={`relative rounded-xl border p-3 ${isAdminAction ? t.accentPanel : t.card}`}>
      <span className="absolute -left-[23px] top-4 size-2.5 rounded-full border-2 border-current bg-white opacity-70" />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className={`text-sm font-semibold ${t.heading}`}>{event.title}</p>
        <time className={`text-[11px] tabular-nums ${t.dim}`}>
          {new Date(event.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </time>
      </div>
      {event.detail && <p className={`mt-1 text-xs ${t.muted}`}>{event.detail}</p>}
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
            isAdminAction ? t.badgeAccent : t.badge
          }`}
        >
          {event.category}
        </span>
        {event.actor && <span className={`text-[11px] ${t.dim}`}>by {event.actor}</span>}
        {event.entityType && event.entityId && (
          <span className={`text-[11px] ${t.dim}`}>· {event.entityType} #{event.entityId}</span>
        )}
      </div>
    </li>
  );
}

// ── Records tab ───────────────────────────────────────────────────────────────

function RecordsTab({ userId, t, isDark, isNgo = false }: { userId: number; t: SaTheme; isDark: boolean; isNgo?: boolean }) {
  const tabs = isNgo ? [...NGO_RECORD_TABS, ...RECORD_TABS] : RECORD_TABS;
  const [type, setType] = useState<SaRecordType>(isNgo ? "NGO_DRIVE" : "REQUEST");
  const [data, setData] = useState<SaPage<SaRecordSummary> | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  // Listings and requests open a full-detail modal (fields + photos).
  const [open, setOpen] = useState<SaRecordSummary | null>(null);
  const clickable = (r: SaRecordSummary) => r.type === "LISTING" || r.type === "REQUEST";

  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    setLoading(true);
    setFailed(false);
    superAdminUserRecords(userId, type, page, 25)
      .then(setData)
      .catch(() => { setFailed(true); toast.error("Couldn't load these records."); })
      .finally(() => setLoading(false));
  }, [userId, type, page, reloadKey]);

  const th = `px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider ${t.dim}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {tabs.map((rt) => (
          <button
            key={rt.key}
            onClick={() => { setType(rt.key); setPage(0); }}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              type === rt.key ? t.chipActive : t.chipInactive
            }`}
          >
            {rt.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className={`size-6 animate-spin ${t.dim}`} />
        </div>
      ) : failed ? (
        <SaLoadError what="these records" onRetry={() => setReloadKey((k) => k + 1)} />
      ) : !data || data.items.length === 0 ? (
        <p className={`py-10 text-center text-sm ${t.muted}`}>No records of this type.</p>
      ) : (
        <div className={`overflow-x-auto rounded-xl border ${t.cardFlat}`}>
          <table className="w-full text-sm">
            <thead className={`border-b ${t.tableHead}`}>
              <tr>
                <th className={th}>#</th>
                <th className={th}>Title</th>
                <th className={th}>Status</th>
                <th className={th}>Detail</th>
                <th className={th}>When</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${t.divide}`}>
              {data.items.map((r) => (
                <tr
                  key={`${r.type}-${r.id}`}
                  onClick={clickable(r) ? () => setOpen(r) : undefined}
                  className={clickable(r) ? `cursor-pointer ${t.rowHover}` : undefined}
                  title={clickable(r) ? "View full details and photos" : undefined}
                >
                  <td className={`px-3 py-2 text-xs tabular-nums ${t.dim}`}>{r.id}</td>
                  <td className={`px-3 py-2 text-xs font-semibold ${t.heading}`}>{r.title}</td>
                  <td className="px-3 py-2">
                    {r.status ? (
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${t.badge}`}>
                        {r.status}
                      </span>
                    ) : (
                      <span className={`text-xs ${t.dim}`}>—</span>
                    )}
                  </td>
                  <td className={`px-3 py-2 text-xs ${t.muted}`}>{r.detail ?? "—"}</td>
                  <td className={`whitespace-nowrap px-3 py-2 text-xs tabular-nums ${t.muted}`}>
                    {r.at ? new Date(r.at).toLocaleDateString("en-GB") : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SaPagination page={data} onPageChange={setPage} label="records" isDark={isDark} />

      {open?.type === "LISTING" && (
        <ListingDetailModal
          row={{ id: open.id, title: open.title, status: open.status }}
          isDark={isDark}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.type === "REQUEST" && (
        <RequestDetailModal
          requestId={Number(open.id)}
          status={open.status}
          title={open.title}
          isDark={isDark}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

// ── Tab chrome ────────────────────────────────────────────────────────────────

function TabButton({
  active, onClick, children, t,
}: { active: boolean; onClick: () => void; children: React.ReactNode; t: SaTheme }) {
  return (
    <button
      onClick={onClick}
      className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition-colors ${
        active ? t.tabActive : t.tabInactive
      }`}
    >
      {children}
    </button>
  );
}
