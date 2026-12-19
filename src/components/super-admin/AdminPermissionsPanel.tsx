"use client";

import { SaLoadError } from "./SaLoadError";
import { useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import {
  superAdminListAdmins, superAdminSetAdminLevels, superAdminCreateStaff,
  superAdminResetStaffPassword, superAdminSetStaffActive,
  type AdminAccount, type AdminCapabilityMap, type AdminAccessLevel, type AdminLevelMap,
} from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Plus, ChevronDown, ChevronRight } from "lucide-react";

/**
 * One row per page in User Access (2026-12-17). Each row is set to No access,
 * View (open and read; the server refuses every change) or Edit. A row may
 * cover more than one capability: `view` is what View grants, `edit` the
 * extra capabilities Edit adds. `readOnly` rows have nothing to change, so Edit
 * is not offered.
 */
type PageRow = { key: string; label: string; hint?: string; view: string[]; edit?: string[]; readOnly?: boolean };

export const PAGE_GROUPS: { label: string; rows: PageRow[] }[] = [
  { label: "Home", rows: [
    { key: "overview", label: "Overview", hint: "Totals and what needs attention", view: ["OVERVIEW"], readOnly: true },
  ] },
  { label: "Review queues", rows: [
    { key: "campaigns", label: "Campaigns", view: ["CAMPAIGNS"] },
    { key: "requests", label: "Requests & NGO queues", hint: "Requests, NGO applications, drives, profile changes", view: ["REQUEST_REVIEW"] },
    { key: "listings", label: "Listings", view: ["LISTING_REVIEW"] },
    { key: "offers", label: "Offers", hint: "Including drive offers and handover feedback", view: ["OFFER_REVIEW"] },
    { key: "matches", label: "Matches", hint: "Including handover photos", view: ["MATCH_INTERVENE"] },
    { key: "payments", label: "Donations & tips queue", view: ["PAYMENT_REVIEW"] },
  ] },
  { label: "Users & support", rows: [
    { key: "users", label: "Users", hint: "Edit adds changing, restricting and suspending users", view: ["USERS_VIEW", "USER_READ"], edit: ["USERS_EDIT", "USER_SUSPEND"] },
    { key: "ngo-directory", label: "NGO directory", view: ["NGO_DIRECTORY"], readOnly: true },
    { key: "signup-blocks", label: "Sign-up blocks", view: ["SIGNUP_BLOCKS"] },
    { key: "issues", label: "Issues", view: ["SUPPORT_CASE_MANAGE"] },
    { key: "help-requests", label: "Help requests", view: ["HELP_REQUESTS"] },
    { key: "complaints", label: "Complaints", view: ["COMPLAINTS"] },
    { key: "interventions", label: "Interventions", view: ["INTERVENTIONS"] },
    { key: "website-assessment", label: "Website Assessment", hint: "Edit adds building fix prompts", view: ["WEBSITE_ASSESSMENT"], edit: ["WEBSITE_ASSESSMENT_PROMPTS"] },
  ] },
  { label: "Messages", rows: [
    { key: "whatsapp", label: "WhatsApp", view: ["WHATSAPP"] },
    { key: "mail-center", label: "Mail Center", view: ["MAIL_CENTER"] },
    { key: "communications", label: "Communications", view: ["COMMUNICATIONS"] },
  ] },
  { label: "Calling CRM", rows: [
    { key: "crm", label: "Call list", view: ["CRM_ACCESS"] },
    { key: "crm-manage", label: "Call team management", hint: "Assigning contacts, team reports", view: ["CRM_MANAGE"] },
  ] },
  { label: "Money", rows: [
    { key: "money", label: "Donations & money", hint: "Edit adds changing donation records", view: ["MONEY_VIEW"], edit: ["MONEY_EDIT"] },
    { key: "fundraisers", label: "Fundraisers", view: ["FUNDRAISER_ADMIN"] },
  ] },
  { label: "Records", rows: [
    { key: "records", label: "Records", hint: "Campaigns, requests, listings, matches, NGO records", view: ["RECORDS_VIEW"], edit: ["RECORDS_EDIT"] },
  ] },
  { label: "Access & platform", rows: [
    { key: "user-access", label: "User Access", hint: "Staff logins and what each person sees", view: ["ADMIN_MANAGE"] },
    { key: "staff-logins", label: "CRM staff logins", view: ["STAFF_LOGINS"] },
    { key: "audit-log", label: "Audit log", view: ["AUDIT_READ"], readOnly: true },
    { key: "governance", label: "Governance", hint: "View shows who read what; revealing needs Edit", view: ["GOVERNANCE"] },
    { key: "website-health", label: "Website health", view: ["WEBSITE_HEALTH"] },
    { key: "sql", label: "SQL Console", hint: "Always read-only for admins", view: ["SQL_CONSOLE"], readOnly: true },
    { key: "autopilot", label: "Autopilot", view: ["AUTOPILOT"] },
  ] },
];

const ALL_ROWS = PAGE_GROUPS.flatMap((g) => g.rows);
const rowCaps = (r: PageRow) => [...r.view, ...(r.edit ?? [])];
const ALL_CAPABILITIES = ALL_ROWS.flatMap(rowCaps);

/** Level of each capability; older responses without `levels` count a grant as Edit. */
function levelsOf(a: AdminAccount): AdminLevelMap {
  if (a.levels) return a.levels;
  return Object.fromEntries(Object.entries(a.permissions).map(([k, v]) => [k, v ? "EDIT" : "NONE"])) as AdminLevelMap;
}

/** A row's level: Edit when everything it covers is Edit, View when any of its view part is open (older grants may hold only some), else No access. */
export function rowLevel(row: PageRow, levels: AdminLevelMap): AdminAccessLevel {
  const has = (c: string) => (levels[c] ?? "NONE") !== "NONE";
  if (!row.view.some(has)) return "NONE";
  if (row.readOnly) return "VIEW";
  return rowCaps(row).every((c) => levels[c] === "EDIT") ? "EDIT" : "VIEW";
}

/** The capability changes that put a row at a level. */
export function rowChanges(row: PageRow, level: AdminAccessLevel): AdminLevelMap {
  const out: AdminLevelMap = {};
  for (const c of row.view) out[c] = level;
  for (const c of row.edit ?? []) out[c] = level === "EDIT" ? "EDIT" : "NONE";
  return out;
}

/** One-click starting points. Applying a preset sets its pages and every other page to No access. */
const PRESETS: { label: string; rows: Record<string, AdminAccessLevel> }[] = [
  { label: "WhatsApp handler", rows: { overview: "VIEW", whatsapp: "EDIT", users: "VIEW" } },
  { label: "Users handler", rows: { overview: "VIEW", users: "EDIT", issues: "EDIT", "help-requests": "EDIT", complaints: "EDIT" } },
  { label: "Email handler", rows: { overview: "VIEW", "mail-center": "EDIT", communications: "EDIT", users: "VIEW" } },
  { label: "NGO reviewer", rows: { overview: "VIEW", "ngo-directory": "VIEW", requests: "EDIT", records: "VIEW" } },
  { label: "Money viewer", rows: { overview: "VIEW", money: "VIEW", payments: "VIEW" } },
];

function presetChanges(rows: Record<string, AdminAccessLevel>): AdminLevelMap {
  const out: AdminLevelMap = {};
  for (const r of ALL_ROWS) Object.assign(out, rowChanges(r, rows[r.key] ?? "NONE"));
  return out;
}

const LEVEL_OPTIONS: { value: AdminAccessLevel; label: string }[] = [
  { value: "VIEW", label: "View" },
  { value: "EDIT", label: "Edit" },
  { value: "NONE", label: "No access" },
];

/** View | Edit | No access for one page. */
function LevelControl({ label, value, readOnly, disabled, onChange }: {
  label: string; value: AdminAccessLevel; readOnly?: boolean; disabled: boolean; onChange: (v: AdminAccessLevel) => void;
}) {
  return (
    <div role="radiogroup" aria-label={`Access to ${label}`}
      className="inline-flex shrink-0 gap-0.5 rounded-full border border-white/80 bg-white/55 p-0.5">
      {LEVEL_OPTIONS.map((o) => {
        const selected = value === o.value;
        const off = disabled || (readOnly && o.value === "EDIT");
        return (
          <button key={o.value} type="button" role="radio" aria-checked={selected} disabled={off}
            title={readOnly && o.value === "EDIT" ? "Nothing to change on this page" : undefined}
            onClick={() => !selected && onChange(o.value)}
            className={`min-h-8 rounded-full px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed ${
              selected
                ? o.value === "NONE" ? "bg-muted text-foreground" : "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground disabled:opacity-40"
            }`}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * User Access: the super admin (or anyone granted it) creates each staff
 * member's own login and decides which panels they see. New logins start
 * with nothing. The backend refuses granting what you don't hold yourself,
 * changing your own access, and touching super admins.
 */
export function AdminPermissionsPanel() {
  const { user } = useAuth();
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  // Unsaved access changes per person: nothing is sent until they press Save.
  const [drafts, setDrafts] = useState<Record<number, AdminLevelMap>>({});

  function load() {
    setLoading(true);
    setFailed(false);
    superAdminListAdmins()
      .then(setAdmins)
      .catch(() => { setFailed(true); toast.error("Failed to load staff logins."); })
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  const myEmail = (user?.email ?? "").toLowerCase();
  const staff = useMemo(() => admins.filter((a) => a.role !== "SUPER_ADMIN"), [admins]);
  const supers = useMemo(() => admins.filter((a) => a.role === "SUPER_ADMIN"), [admins]);

  function patch(id: number, fn: (a: AdminAccount) => AdminAccount) {
    setAdmins((prev) => prev.map((a) => (a.id === id ? fn(a) : a)));
  }

  /** Only the draft entries that differ from what is saved. */
  function pendingOf(admin: AdminAccount): AdminLevelMap {
    const saved = levelsOf(admin);
    return Object.fromEntries(
      Object.entries(drafts[admin.id] ?? {}).filter(([k, v]) => (saved[k] ?? "NONE") !== v)
    ) as AdminLevelMap;
  }

  function edit(admin: AdminAccount, changes: AdminLevelMap) {
    setDrafts((d) => ({ ...d, [admin.id]: { ...(d[admin.id] ?? {}), ...changes } }));
  }

  function discard(admin: AdminAccount) {
    setDrafts(({ [admin.id]: _dropped, ...rest }) => rest);
  }

  async function save(admin: AdminAccount) {
    const changes = pendingOf(admin);
    if (Object.keys(changes).length === 0) { discard(admin); return; }
    setBusy(`${admin.id}:save`);
    try {
      const saved = await superAdminSetAdminLevels(admin.id, changes);
      const permissions: AdminCapabilityMap = Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, v !== "NONE"]));
      patch(admin.id, (a) => ({ ...a, levels: saved, permissions }));
      discard(admin);
      toast.success(`Access saved for ${admin.fullName}.`);
    } catch (e) {
      // The draft stays, so nothing chosen is lost; the server said why.
      toast.error(e instanceof Error ? e.message : "Failed to save access.");
    } finally {
      setBusy(null);
    }
  }

  const anyUnsaved = admins.some((a) => Object.keys(pendingOf(a)).length > 0);
  useEffect(() => {
    if (!anyUnsaved) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyUnsaved]);

  async function toggleActive(admin: AdminAccount) {
    setBusy(`${admin.id}:active`);
    try {
      await superAdminSetStaffActive(admin.id, !admin.active);
      patch(admin.id, (a) => ({ ...a, active: !a.active }));
      toast.success(admin.active ? "Login disabled." : "Login enabled.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to change the login.");
    } finally {
      setBusy(null);
    }
  }

  async function resetPassword(admin: AdminAccount, password: string) {
    setBusy(`${admin.id}:password`);
    try {
      await superAdminResetStaffPassword(admin.id, password);
      toast.success("Password changed. Share it with them in person, not in chat.");
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to change the password.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  }
  if (failed) return <SaLoadError what="staff logins" onRetry={load} />;

  const activeCount = staff.filter((a) => a.active).length;

  return (
    <div className="space-y-3">
      {/* Compact header (2026-12-19): the three counts on one line instead of three cards. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          <Stat label="Staff logins" value={staff.length} />
          <Stat label="Active" value={activeCount} />
          <Stat label="Super admins" value={supers.length} />
        </dl>
        <Button size="sm" onClick={() => setCreating((v) => !v)}>
          <Plus className="size-4" aria-hidden /> New staff login
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Each person gets their own login. Set every page to View, Edit or No access. View opens the page but blocks every change. New logins start with no access.
      </p>

      {creating && (
        <CreateStaffForm
          onCancel={() => setCreating(false)}
          onCreated={(a) => { setAdmins((prev) => [...prev, a]); setCreating(false); setOpen(a.id); }}
        />
      )}

      {staff.length === 0 && !creating && (
        <p className="py-10 text-center text-xs text-muted-foreground">No staff logins yet. Create the first one above.</p>
      )}

      {staff.length > 0 && (
      <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60 bg-card">
      {staff.map((admin) => {
        const isMe = admin.email.toLowerCase() === myEmail;
        const pending = pendingOf(admin);
        const changedRows = ALL_ROWS.filter((r) => [...r.view, ...(r.edit ?? [])].some((c) => c in pending)).length;
        const dirty = changedRows > 0;
        const levels = { ...levelsOf(admin), ...(drafts[admin.id] ?? {}) };
        const openRows = ALL_ROWS.filter((r) => rowLevel(r, levels) !== "NONE").length;
        const expanded = open === admin.id;
        return (
          <li key={admin.id} className={expanded ? "bg-muted/30" : undefined}>
            <div className="space-y-3 px-3 py-2">
              <button type="button" onClick={() => setOpen(expanded ? null : admin.id)}
                aria-expanded={expanded}
                className="flex min-h-11 w-full flex-wrap items-center justify-between gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <span className="self-center">{expanded ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}</span>
                  <span className="font-medium">{admin.fullName}</span>
                  <span className="truncate text-xs text-muted-foreground">{admin.email}</span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {isMe && <Badge variant="secondary">You</Badge>}
                  {!admin.active && <Badge variant="destructive">Disabled</Badge>}
                  {dirty && <Badge variant="secondary">Unsaved changes</Badge>}
                  <Badge variant="outline">{openRows === 0 ? "No access" : `${openRows} page${openRows === 1 ? "" : "s"}`}</Badge>
                </span>
              </button>

              {expanded && isMe && (
                <p className="text-xs text-muted-foreground">You can&apos;t change your own access. Ask another person with User Access.</p>
              )}

              {expanded && !isMe && (
                <div className="space-y-4">
                  {dirty && <SaveBar count={changedRows} saving={busy === `${admin.id}:save`} disabled={busy !== null}
                    onSave={() => save(admin)} onDiscard={() => discard(admin)} />}
                  <div className="flex flex-wrap gap-2">
                    {PRESETS.map((p) => (
                      <Button key={p.label} size="sm" variant="outline" disabled={busy !== null}
                        onClick={() => edit(admin, presetChanges(p.rows))}>{p.label}</Button>
                    ))}
                    <Button size="sm" variant="outline" disabled={busy !== null}
                      onClick={() => edit(admin, Object.fromEntries(ALL_CAPABILITIES.map((c) => [c, "NONE"])) as AdminLevelMap)}>
                      Remove all
                    </Button>
                  </div>

                  {PAGE_GROUPS.map((group) => (
                    <div key={group.label}>
                      <p className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">{group.label}</p>
                      <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
                        {group.rows.map((row) => (
                          <li key={row.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3 py-2">
                            <span className="min-w-0">
                              <span className="block text-sm font-medium">{row.label}</span>
                              {row.hint && <span className="block text-xs text-muted-foreground">{row.hint}</span>}
                            </span>
                            <LevelControl label={row.label} value={rowLevel(row, levels)} readOnly={row.readOnly}
                              disabled={busy !== null}
                              onChange={(v) => edit(admin, rowChanges(row, v))} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}

                  {dirty && <SaveBar count={changedRows} saving={busy === `${admin.id}:save`} disabled={busy !== null}
                    onSave={() => save(admin)} onDiscard={() => discard(admin)} />}

                  <LoginControls admin={admin} busy={busy !== null}
                    onToggleActive={() => toggleActive(admin)} onResetPassword={(p) => resetPassword(admin, p)} />
                </div>
              )}
            </div>
          </li>
        );
      })}
      </ul>
      )}

      {supers.length > 0 && (
        <div className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
          <p className="mb-1 font-medium">Super admins: always full access, set only in the backend</p>
          {supers.map((s) => <p key={s.id}>{s.fullName} · {s.email}</p>)}
        </div>
      )}
    </div>
  );
}

/** Shown at the top and bottom of a person's access once anything changes. */
function SaveBar({ count, saving, disabled, onSave, onDiscard }: {
  count: number; saving: boolean; disabled: boolean; onSave: () => void; onDiscard: () => void;
}) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/70 bg-amber-50/80 px-3 py-2">
      <span className="text-xs font-medium">
        {count} page{count === 1 ? "" : "s"} changed. Not saved yet.
      </span>
      <span className="flex gap-2">
        <Button size="sm" variant="outline" disabled={disabled} onClick={onDiscard}>Discard</Button>
        <Button size="sm" disabled={disabled} onClick={onSave}>
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden />} Save changes
        </Button>
      </span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="order-2 text-xs text-muted-foreground">{label}</dt>
      <dd className="order-1 text-lg font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function CreateStaffForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: (a: AdminAccount) => void }) {
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", password: "" });
  const [saving, setSaving] = useState(false);
  const valid = form.fullName.trim() && /\S+@\S+\.\S+/.test(form.email) && form.phone.trim() && form.password.length >= 8;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    try {
      const created = await superAdminCreateStaff({ ...form, email: form.email.trim().toLowerCase() });
      toast.success("Login created with no access. Choose what they can see.");
      onCreated(created);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create the login.");
    } finally {
      setSaving(false);
    }
  }

  const field = (key: keyof typeof form, label: string, type = "text") => (
    <label className="space-y-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <Input type={type} value={form[key]} autoComplete={type === "password" ? "new-password" : "off"}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
    </label>
  );

  return (
    <Card>
      <CardContent className="py-2">
        <form onSubmit={submit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {field("fullName", "Full name")}
            {field("email", "Work email", "email")}
            {field("phone", "Phone")}
            {field("password", "First password (min 8 characters)", "password")}
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!valid || saving}>
              {saving && <Loader2 className="size-4 animate-spin" aria-hidden />} Create login
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function LoginControls({ admin, busy, onToggleActive, onResetPassword }: {
  admin: AdminAccount; busy: boolean; onToggleActive: () => void; onResetPassword: (p: string) => Promise<boolean>;
}) {
  const [pw, setPw] = useState("");
  return (
    <div className="flex flex-wrap items-end gap-2 border-t pt-3">
      <label className="space-y-1 text-xs">
        <span className="text-muted-foreground">New password</span>
        <Input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className="w-56" />
      </label>
      <Button size="sm" variant="outline" disabled={busy || pw.length < 8}
        onClick={async () => { if (await onResetPassword(pw)) setPw(""); }}>Change password</Button>
      <Button size="sm" variant={admin.active ? "destructive" : "default"} disabled={busy} onClick={onToggleActive}>
        {admin.active ? "Disable login" : "Enable login"}
      </Button>
    </div>
  );
}
