"use client";

import { SaLoadError } from "./SaLoadError";
import { useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import {
  superAdminListAdmins, superAdminSetAdminPermissions, superAdminCreateStaff,
  superAdminResetStaffPassword, superAdminSetStaffActive,
  type AdminAccount, type AdminCapabilityMap,
} from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Plus, ChevronDown, ChevronRight } from "lucide-react";

/**
 * Every panel of the one admin console, grouped as the sidebar groups them.
 * Mirrors the backend AdminCapability enum; the backend is the authority on
 * which exist and enforces each one (AdminCapabilityFilter).
 */
export const CAPABILITY_GROUPS: { label: string; capabilities: string[] }[] = [
  { label: "Home", capabilities: ["OVERVIEW"] },
  { label: "Review queues", capabilities: ["REQUEST_REVIEW", "LISTING_REVIEW", "OFFER_REVIEW", "MATCH_INTERVENE", "CAMPAIGNS"] },
  { label: "Users", capabilities: ["USERS_VIEW", "USERS_EDIT", "USER_READ", "USER_RESTRICT", "USER_SUSPEND", "SIGNUP_BLOCKS", "NGO_DIRECTORY"] },
  { label: "Support", capabilities: ["SUPPORT_CASE_MANAGE", "HELP_REQUESTS", "COMPLAINTS", "INTERVENTIONS", "WEBSITE_ASSESSMENT", "WEBSITE_ASSESSMENT_PROMPTS"] },
  { label: "Messages", capabilities: ["WHATSAPP", "MAIL_CENTER", "COMMUNICATIONS", "COMMUNICATION_MODERATE"] },
  { label: "Calling CRM", capabilities: ["CRM_ACCESS", "CRM_MANAGE"] },
  { label: "Money", capabilities: ["MONEY_VIEW", "MONEY_EDIT", "PAYMENT_REVIEW", "FUNDRAISER_ADMIN"] },
  { label: "Records", capabilities: ["RECORDS_VIEW", "RECORDS_EDIT"] },
  {
    label: "Sensitive",
    capabilities: [
      "ADMIN_MANAGE", "STAFF_LOGINS", "AUDIT_READ", "GOVERNANCE", "WEBSITE_HEALTH", "SQL_CONSOLE",
      "IDENTITY_DOCUMENT_VIEW", "SENSITIVE_DATA_REVEAL", "FRAUD_REVIEW", "PLATFORM_CONFIGURE", "AUTOPILOT",
    ],
  },
];

export const CAPABILITY_LABELS: Record<string, string> = {
  OVERVIEW: "Overview",
  CAMPAIGNS: "Campaign review",
  REQUEST_REVIEW: "Requests & NGO queues",
  LISTING_REVIEW: "Listings",
  OFFER_REVIEW: "Offers",
  MATCH_INTERVENE: "Matches",
  USERS_VIEW: "Users: view",
  USERS_EDIT: "Users: edit & restrict",
  USER_READ: "User journey",
  USER_RESTRICT: "Restrict users (queues)",
  USER_SUSPEND: "Suspend users (queues)",
  SIGNUP_BLOCKS: "Sign-up blocks",
  NGO_DIRECTORY: "NGO directory",
  SUPPORT_CASE_MANAGE: "Issues",
  HELP_REQUESTS: "Help requests",
  COMPLAINTS: "Complaints",
  INTERVENTIONS: "Interventions",
  WEBSITE_ASSESSMENT: "Website Assessment",
  WEBSITE_ASSESSMENT_PROMPTS: "Build fix prompts",
  WHATSAPP: "WhatsApp",
  MAIL_CENTER: "Mail Center",
  COMMUNICATIONS: "Communications",
  COMMUNICATION_MODERATE: "Moderate chat & calls",
  CRM_ACCESS: "Call list",
  CRM_MANAGE: "Manage call list",
  MONEY_VIEW: "Money: view",
  MONEY_EDIT: "Money: edit donations",
  PAYMENT_REVIEW: "Donations & tips (queues)",
  FUNDRAISER_ADMIN: "Fundraisers",
  RECORDS_VIEW: "Records: view",
  RECORDS_EDIT: "Records: edit",
  ADMIN_MANAGE: "User Access",
  STAFF_LOGINS: "CRM staff logins",
  AUDIT_READ: "Audit log",
  GOVERNANCE: "Governance",
  WEBSITE_HEALTH: "Website health",
  SQL_CONSOLE: "SQL Console (read-only)",
  IDENTITY_DOCUMENT_VIEW: "Identity documents",
  SENSITIVE_DATA_REVEAL: "Reveal personal data",
  FRAUD_REVIEW: "Fraud review",
  PLATFORM_CONFIGURE: "Platform configuration",
  AUTOPILOT: "Autopilot",
};

/** One-click starting points. Applying a preset turns its panels on and every other panel off. */
const PRESETS: { label: string; capabilities: string[] }[] = [
  { label: "WhatsApp handler", capabilities: ["OVERVIEW", "WHATSAPP", "USERS_VIEW"] },
  { label: "Users handler", capabilities: ["OVERVIEW", "USERS_VIEW", "USERS_EDIT", "USER_READ", "SUPPORT_CASE_MANAGE", "HELP_REQUESTS", "COMPLAINTS"] },
  { label: "Email handler", capabilities: ["OVERVIEW", "MAIL_CENTER", "COMMUNICATIONS", "USERS_VIEW"] },
  { label: "NGO reviewer", capabilities: ["OVERVIEW", "NGO_DIRECTORY", "REQUEST_REVIEW", "RECORDS_VIEW"] },
  { label: "Money viewer", capabilities: ["OVERVIEW", "MONEY_VIEW", "PAYMENT_REVIEW"] },
];

const ALL_CAPABILITIES = CAPABILITY_GROUPS.flatMap((g) => g.capabilities);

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

  async function apply(admin: AdminAccount, changes: AdminCapabilityMap, key: string) {
    const before = admin.permissions;
    setBusy(key);
    patch(admin.id, (a) => ({ ...a, permissions: { ...a.permissions, ...changes } }));
    try {
      const saved = await superAdminSetAdminPermissions(admin.id, changes);
      patch(admin.id, (a) => ({ ...a, permissions: saved }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update access.");
      patch(admin.id, (a) => ({ ...a, permissions: before }));
    } finally {
      setBusy(null);
    }
  }

  function applyPreset(admin: AdminAccount, preset: (typeof PRESETS)[number]) {
    const changes: AdminCapabilityMap = {};
    for (const c of ALL_CAPABILITIES) changes[c] = preset.capabilities.includes(c);
    void apply(admin, changes, `${admin.id}:preset`).then(() => toast.success(`${preset.label} access applied.`));
  }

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
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Staff logins" value={staff.length} />
        <Stat label="Active" value={activeCount} />
        <Stat label="Super admins" value={supers.length} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Each person gets their own login and sees only the panels you switch on. New logins start with nothing.
        </p>
        <Button size="sm" onClick={() => setCreating((v) => !v)}>
          <Plus className="size-4" aria-hidden /> New staff login
        </Button>
      </div>

      {creating && (
        <CreateStaffForm
          onCancel={() => setCreating(false)}
          onCreated={(a) => { setAdmins((prev) => [...prev, a]); setCreating(false); setOpen(a.id); }}
        />
      )}

      {staff.length === 0 && !creating && (
        <p className="py-10 text-center text-xs text-muted-foreground">No staff logins yet. Create the first one above.</p>
      )}

      {staff.map((admin) => {
        const isMe = admin.email.toLowerCase() === myEmail;
        const granted = ALL_CAPABILITIES.filter((c) => admin.permissions[c] === true);
        const expanded = open === admin.id;
        return (
          <Card key={admin.id}>
            <CardContent className="space-y-3 py-2">
              <button type="button" onClick={() => setOpen(expanded ? null : admin.id)}
                aria-expanded={expanded}
                className="flex w-full flex-wrap items-center justify-between gap-2 text-left">
                <span className="flex items-center gap-2">
                  {expanded ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                  <span>
                    <span className="block font-medium">{admin.fullName}</span>
                    <span className="block text-xs text-muted-foreground">{admin.email}</span>
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {isMe && <Badge variant="secondary">You</Badge>}
                  {!admin.active && <Badge variant="destructive">Disabled</Badge>}
                  <Badge variant="outline">{granted.length === 0 ? "No access" : `${granted.length} panel${granted.length === 1 ? "" : "s"}`}</Badge>
                </span>
              </button>

              {expanded && isMe && (
                <p className="text-xs text-muted-foreground">You can&apos;t change your own access. Ask another person with User Access.</p>
              )}

              {expanded && !isMe && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {PRESETS.map((p) => (
                      <Button key={p.label} size="sm" variant="outline" disabled={busy !== null}
                        onClick={() => applyPreset(admin, p)}>{p.label}</Button>
                    ))}
                    <Button size="sm" variant="outline" disabled={busy !== null}
                      onClick={() => apply(admin, Object.fromEntries(ALL_CAPABILITIES.map((c) => [c, false])), `${admin.id}:preset`)}>
                      Remove all
                    </Button>
                  </div>

                  {CAPABILITY_GROUPS.map((group) => (
                    <div key={group.label}>
                      <p className="mb-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">{group.label}</p>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {group.capabilities.map((cap) => (
                          <label key={cap} className="flex items-center gap-2 text-xs">
                            <Switch
                              checked={admin.permissions[cap] === true}
                              disabled={busy !== null}
                              onCheckedChange={(checked) => apply(admin, { [cap]: checked }, `${admin.id}:${cap}`)}
                            />
                            {CAPABILITY_LABELS[cap] ?? cap}
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}

                  <LoginControls admin={admin} busy={busy !== null}
                    onToggleActive={() => toggleActive(admin)} onResetPassword={(p) => resetPassword(admin, p)} />
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      {supers.length > 0 && (
        <div className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
          <p className="mb-1 font-medium">Super admins: always full access, set only in the backend</p>
          {supers.map((s) => <p key={s.id}>{s.fullName} · {s.email}</p>)}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="py-2">
        <p className="text-2xl font-black tabular-nums">{value}</p>
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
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
