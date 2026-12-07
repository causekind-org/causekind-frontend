"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import {
  superAdminCreateCrmStaff, superAdminCrmStaff, superAdminResetCrmStaffPassword, superAdminSetCrmStaffActive,
  type CrmStaffAccount,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const EMPTY = { fullName: "", loginId: "", phone: "", password: "" };

/** Super admin: the logins staff use at /crm. Passwords can be reset, never shown. */
export function CrmStaffPanel() {
  const [staff, setStaff] = useState<CrmStaffAccount[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [resetFor, setResetFor] = useState<number | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const load = useCallback(() => {
    superAdminCrmStaff().then(setStaff).catch(() => toast.error("Could not load the CRM logins."));
  }, []);

  useEffect(load, [load]);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      load();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save that.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => superAdminCreateCrmStaff(form), "Login created. Share the ID and password with the staff member.")) {
      setForm(EMPTY);
    }
  }

  async function reset(id: number) {
    if (await run(() => superAdminResetCrmStaffPassword(id, newPassword), "Password changed. They are signed out everywhere.")) {
      setResetFor(null);
      setNewPassword("");
    }
  }

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="ck-page-title">CRM staff logins</h2>
        <p className="text-xs text-muted-foreground">
          Staff sign in at <span className="font-mono">/crm</span> and can only use the CRM. Nobody can see a password later, so if one is forgotten, set a new one here.
        </p>
      </div>

      <Card>
        <CardContent className="py-3">
          <form onSubmit={create} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto]">
            <label className="space-y-1 text-xs font-medium">Name
              <Input className="h-9 text-xs" value={form.fullName} onChange={set("fullName")} maxLength={120} placeholder="Priya Sharma" />
            </label>
            <label className="space-y-1 text-xs font-medium">Login ID
              <Input className="h-9 text-xs" value={form.loginId} onChange={set("loginId")} maxLength={40} placeholder="priya" autoComplete="off" />
            </label>
            <label className="space-y-1 text-xs font-medium">Phone
              <Input className="h-9 text-xs" value={form.phone} onChange={set("phone")} inputMode="tel" placeholder="98xxxxxxxx" />
            </label>
            <label className="space-y-1 text-xs font-medium">Password (8+ characters)
              <Input className="h-9 text-xs" type="text" value={form.password} onChange={set("password")} autoComplete="new-password" />
            </label>
            <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-1">
              <Button type="submit" size="sm" className="h-9 text-xs" disabled={busy || !form.fullName.trim() || !form.loginId.trim() || !form.phone.trim() || form.password.length < 8}>
                Create login
              </Button>
            </div>
          </form>
          <p className="mt-2 text-2xs text-muted-foreground">Their name is also added to the Called by list.</p>
        </CardContent>
      </Card>

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[640px] text-xs">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-3 py-2 text-2xs uppercase tracking-wider font-semibold">Name</th>
              <th className="px-3 py-2 text-2xs uppercase tracking-wider font-semibold">Login ID</th>
              <th className="px-3 py-2 text-2xs uppercase tracking-wider font-semibold">Phone</th>
              <th className="px-3 py-2 text-2xs uppercase tracking-wider font-semibold">Status</th>
              <th className="px-3 py-2 text-2xs uppercase tracking-wider" />
            </tr>
          </thead>
          <tbody>
            {staff.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">No CRM logins yet.</td></tr>
            )}
            {staff.map((s) => (
              <tr key={s.id} className="border-t align-middle">
                <td className="px-3 py-2 font-semibold">{s.fullName}</td>
                <td className="px-3 py-2 font-mono">{s.loginId.replace(/@crm\.causekind$/, "")}</td>
                <td className="px-3 py-2 tabular-nums">{s.phone}</td>
                <td className="px-3 py-2">
                  <Badge className="text-2xs" variant={s.active ? "secondary" : "outline"}>{s.active ? "Active" : "Turned off"}</Badge>
                </td>
                <td className="space-y-2 px-3 py-2 text-right">
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <Button size="sm" className="h-8 text-xs" variant="outline" disabled={busy}
                      onClick={() => { setResetFor(resetFor === s.id ? null : s.id); setNewPassword(""); }}>
                      Set new password
                    </Button>
                    <Button size="sm" className="h-8 text-xs" variant={s.active ? "ghost" : "outline"} disabled={busy}
                      onClick={() => run(() => superAdminSetCrmStaffActive(s.id, !s.active), s.active ? "Login turned off." : "Login turned on.")}>
                      {s.active ? "Turn off" : "Turn on"}
                    </Button>
                  </div>
                  {resetFor === s.id && (
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Input className="h-8 w-44 text-xs" aria-label={`New password for ${s.fullName}`} placeholder="New password"
                        value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
                      <Button size="sm" className="h-8 text-xs" disabled={busy || newPassword.length < 8} onClick={() => reset(s.id)}>Save</Button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
