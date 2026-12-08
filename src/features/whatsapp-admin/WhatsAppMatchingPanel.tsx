"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import {
  waApproveRequest, waRejectRequest, waAssignMatch, waCancelMatch, waDropoffMatch, waMatchRequests, waMatches, waMatchStock, waShipMatch,
  type WhatsAppMatch, type WhatsAppMatchType, type WhatsAppOpenRequest, type WhatsAppStockItem,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { StatusBadge, type StatusTone } from "@/components/staff/primitives";
import { WhatsAppSelect, WhatsAppTable, waWhen } from "./WhatsAppAdminBits";
import { WhatsAppUploads } from "./WhatsAppRegistrationsPanel";

/** Account phones may be stored as 10 digits; WhatsApp chats use 91XXXXXXXXXX. */
function waPhone(p: string | null) {
  if (!p) return null;
  const d = p.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
}

const STATUS: Record<string, [string, StatusTone]> = {
  DONOR_PENDING: ["Waiting for donor: still has it?", "waiting"],
  DONOR_LOCATION: ["Waiting for donor's location", "waiting"],
  DONOR_METHOD: ["Waiting for donor: drop-off or courier", "waiting"],
  DONOR_PAYS: ["Waiting for donor: who pays courier", "waiting"],
  ASSIGNED: ["Waiting for donee to accept", "waiting"],
  AWAITING_ADDRESS: ["Waiting for donee's address", "waiting"],
  READY_TO_SHIP: ["Ready to ship (team)", "info"],
  DONOR_SENDING: ["Donor to send by courier", "info"],
  DONOR_TRACKING: ["Waiting for donor's tracking no.", "waiting"],
  DROPOFF_TO_ARRANGE: ["Drop-off: arrange with donor", "info"],
  DROPOFF_SCHEDULED: ["Drop-off scheduled", "info"],
  SHIPPED: ["On the way", "info"],
  AWAITING_PHOTO: ["Waiting for donee's photo", "waiting"],
  DELIVERED: ["Delivered", "success"],
  DECLINED: ["Said no", "neutral"],
  CANCELLED: ["Cancelled", "danger"],
};
const DONE = ["DELIVERED", "DECLINED", "CANCELLED"];

function errorText(e: unknown, fallback: string) {
  return e instanceof Error && e.message ? e.message : fallback;
}

function handoverText(m: WhatsAppMatch) {
  if (m.matchType === "INVENTORY") return "From CauseKind inventory · donee pays courier";
  const parts: string[] = [];
  if (m.distanceKm != null) parts.push(`${m.distanceKm} km apart`);
  if (m.handover === "DROPOFF") parts.push("Drop-off by donor");
  if (m.handover === "COURIER") parts.push(`Courier · ${m.courierPaidBy === "DONOR" ? "donor pays" : "donee pays"}`);
  return parts.join(" · ") || "Donor sends it directly";
}

/**
 * Matching. Inventory (Option A): items received by CauseKind go to WhatsApp item requests and the team ships
 * them. Direct (Option B): the donor sends it straight to the donee, by courier or a drop-off within 10 km.
 */
export function WhatsAppMatchingPanel() {
  const [type, setType] = useState<WhatsAppMatchType>("INVENTORY");
  const [stock, setStock] = useState<WhatsAppStockItem[]>([]);
  const [requests, setRequests] = useState<WhatsAppOpenRequest[]>([]);
  const [matches, setMatches] = useState<WhatsAppMatch[]>([]);
  const [itemId, setItemId] = useState<number | null>(null);
  const [requestId, setRequestId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [filter, setFilter] = useState("open");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: number; kind: "ship" | "dropoff" } | null>(null);
  const [courier, setCourier] = useState("");
  const [tracking, setTracking] = useState("");
  const [when, setWhen] = useState("");
  const [checking, setChecking] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const load = useCallback(() => {
    Promise.all([waMatchStock(type), waMatchRequests(), waMatches()])
      .then(([s, r, m]) => { setStock(s); setRequests(r); setMatches(m); })
      .catch(() => toast.error("Could not load matching."));
  }, [type]);
  useEffect(load, [load]);

  const item = stock.find((s) => s.id === itemId) ?? null;
  const req = requests.find((r) => r.id === requestId) ?? null;
  const maxQty = item && req ? Math.min(item.available, req.remaining) : 1;
  const shown = useMemo(() => matches.filter((m) => m.matchType === type
    && (filter === "all" || (filter === "open") !== DONE.includes(m.status))), [matches, filter, type]);

  function switchType(t: WhatsAppMatchType) {
    setType(t); setItemId(null); setRequestId(null); setQty(1); setEditing(null);
  }

  async function run(action: () => Promise<unknown>, ok: string, fail: string) {
    setBusy(true);
    try {
      await action();
      toast.success(ok);
      setEditing(null);
      load();
    } catch (e) {
      toast.error(errorText(e, fail));
    } finally {
      setBusy(false);
    }
  }

  async function assign() {
    if (!item || !req) return;
    setBusy(true);
    try {
      const m = await waAssignMatch({ itemDonationId: item.id, requestId: req.id, quantity: Math.min(Math.max(qty, 1), maxQty) });
      const who = type === "DIRECT" ? "donor" : "donee";
      if (m.messageSent) toast.success(`Assigned. The ${who} was messaged on WhatsApp.`);
      else toast.error(`Assigned, but the WhatsApp message to the ${who} could not be sent. Try the Inbox.`);
      setItemId(null); setRequestId(null); setQty(1);
      load();
    } catch (e) {
      toast.error(errorText(e, "Could not assign."));
    } finally {
      setBusy(false);
    }
  }

  function cancel(id: number) {
    const reason = window.prompt("Why is this match cancelled? (both sides will see this)");
    if (reason === null) return;
    run(() => waCancelMatch(id, reason), "Match cancelled. The item is free again.", "Could not cancel.");
  }

  const pick = "cursor-pointer border-t align-top hover:bg-[#fdf2f6]";
  const picked = "bg-[#fbe3ec]";
  const tab = (t: WhatsAppMatchType, label: string) => (
    <button type="button" onClick={() => switchType(t)}
      className={`rounded-full px-4 py-1.5 text-sm font-medium ${type === t ? "bg-[#d9467a] text-white" : "bg-white text-slate-700 ring-1 ring-[color:var(--wa-line)]"}`}>
      {label}
    </button>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2">
        {tab("INVENTORY", "Inventory (CauseKind ships)")}
        {tab("DIRECT", "Direct (donor sends)")}
        <span className="text-sm text-[color:var(--st-text-2)]">
          {type === "INVENTORY"
            ? "Items received by CauseKind. The donee pays the courier."
            : "The donor sends it directly: drop-off within 10 km, or courier paid by the donor or the donee."}
        </span>
      </div>

      <section className="grid gap-6">
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">1. {type === "INVENTORY" ? "Item in CauseKind inventory" : "Donor offer (direct)"}</h2>
          <p className="text-sm text-[color:var(--st-text-2)]">
            {type === "INVENTORY" ? <>Items marked <b>Received</b> on the Items page.</> : "Offers where the donor chose to hand it over directly."}
          </p>
          <WhatsAppTable head={["Item", "Condition", "Available", "Donor"]} empty={stock.length === 0}>
            {stock.map((s) => (
              <tr key={s.id} className={`${pick} ${s.id === itemId ? picked : ""}`} onClick={() => setItemId(s.id)}>
                <td className="px-3 py-2.5 font-medium">#{s.id} {s.itemName}</td>
                <td className="px-3 py-2.5">{s.condition ?? "—"}</td>
                <td className="px-3 py-2.5">{s.available} of {s.quantity}</td>
                <td className="px-3 py-2.5 text-[13px]">{s.donorName ?? "—"}{s.donorCity ? `, ${s.donorCity}` : ""}</td>
              </tr>
            ))}
          </WhatsAppTable>
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">2. Donee request</h2>
          <p className="text-sm text-[color:var(--st-text-2)]">Requests sent on WhatsApp, longest waiting first.</p>
          <WhatsAppTable head={["Request", "Needs", "Urgency", "Donee", "Waiting since", "Check"]} empty={requests.length === 0}>
            {requests.map((r) => (
              <Fragment key={r.id}>
                <tr className={`${pick} ${r.id === requestId ? picked : ""}`} onClick={() => setRequestId(r.id)}>
                  <td className="px-3 py-2.5">
                    <span className="font-medium">#{r.id} {r.title}</span>
                    <p className="text-[12px] text-slate-500">{r.category ?? ""}</p>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{r.remaining} of {r.quantity}</td>
                  <td className="px-3 py-2.5">{r.urgency ?? "—"}</td>
                  <td className="px-3 py-2.5 text-[13px]">{r.doneeName ?? "—"}{r.city && r.city !== "-" ? `, ${r.city}` : ""}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{waWhen(r.createdAt)}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {r.verified ? <StatusBadge label="Verified" tone="success" /> : (
                      <Button size="sm" variant={checking === r.id ? "default" : "outline"}
                        onClick={(e) => { e.stopPropagation(); setRejectReason(""); setChecking(checking === r.id ? null : r.id); }}>
                        {checking === r.id ? "Close" : "Check & verify"}
                      </Button>
                    )}
                  </td>
                </tr>
                {checking === r.id && (
                  <tr className="border-t bg-slate-50">
                    <td colSpan={6} className="space-y-4 px-4 py-4">
                      <div className="text-sm">
                        <p className="font-semibold">Check {r.doneeName ?? "the donee"} before approving</p>
                        <p className="text-[13px] text-slate-600">Look at the intro video, ID, address proof and selfie. Approve only if they match the person and the need is real.</p>
                        {r.reason && <p className="mt-2 text-[13px]"><b>Why they need it:</b> {r.reason}</p>}
                      </div>
                      <WhatsAppUploads phone={waPhone(r.doneePhone)} userId={r.doneeUserId} />
                      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                        <Button disabled={busy} onClick={() => run(() => waApproveRequest(r.id),
                          "Request approved. You can assign an item now.", "Could not approve.").then(() => setChecking(null))}>
                          Approve donee &amp; request
                        </Button>
                        <input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Reason for rejecting (sent to the donee)" className="h-9 min-w-[260px] flex-1 rounded-md border px-2 text-sm" />
                        <Button variant="destructive" disabled={busy || !rejectReason.trim()}
                          onClick={() => run(() => waRejectRequest(r.id, rejectReason.trim()),
                            "Request rejected. The donee was told on WhatsApp.", "Could not reject.").then(() => setChecking(null))}>
                          Reject
                        </Button>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </WhatsAppTable>
        </div>
      </section>

      <section className="flex flex-wrap items-end gap-3 rounded-xl border border-[color:var(--wa-line)] bg-white p-4">
        <div className="min-w-[240px] flex-1 text-sm">
          <p className="font-semibold">3. Assign</p>
          <p className="text-[color:var(--st-text-2)]">
            {item ? `#${item.id} ${item.itemName}` : "Pick an item"} → {req ? `#${req.id} ${req.title} (${req.doneeName ?? "donee"})` : "pick a request"}
          </p>
          <p className="mt-1 text-[12px] text-slate-500">
            {type === "DIRECT" ? "The donor is asked first. Each side has 48 hours to reply." : "The donee is asked about the courier charges."}
          </p>
          {req && !req.verified && <p className="mt-1 text-[12px] text-amber-700">This donee is not verified yet. Use Check &amp; verify on the request first.</p>}
        </div>
        <label className="text-sm">
          Quantity
          <input type="number" min={1} max={maxQty} value={qty} onChange={(e) => setQty(Number(e.target.value) || 1)}
            className="ml-2 w-20 rounded-md border px-2 py-1" />
        </label>
        <Button disabled={!item || !req || busy} onClick={assign}>Assign</Button>
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-lg font-semibold">Matches</h2>
          <WhatsAppSelect label="Show" value={filter} onChange={setFilter}
            options={[["open", "In progress"], ["done", "Finished"], ["all", "All"]]} />
        </div>
        <WhatsAppTable head={["Match", "Item → request", "Status", "How / delivery", "Updated", ""]} empty={shown.length === 0}>
          {shown.map((m) => {
            const [label, tone] = STATUS[m.status] ?? [m.status, "neutral" as StatusTone];
            const canShip = m.matchType === "INVENTORY"
              ? ["READY_TO_SHIP", "SHIPPED"].includes(m.status)
              : m.handover === "COURIER" && ["DONOR_SENDING", "DONOR_TRACKING", "SHIPPED"].includes(m.status);
            const canDrop = m.handover === "DROPOFF" && ["DROPOFF_TO_ARRANGE", "DROPOFF_SCHEDULED"].includes(m.status);
            return (
              <tr key={m.id} className="border-t align-top">
                <td className="px-3 py-2.5 font-medium">#{m.id}<p className="text-[11px] font-normal text-slate-500">by {m.assignedBy}</p></td>
                <td className="px-3 py-2.5 text-[13px]">
                  <b>{m.quantity} × {m.itemName}</b> from {m.donorName ?? "donor"}
                  {m.donorPhone && <span className="font-mono text-[11px]"> +{m.donorPhone}</span>}
                  <p>→ {m.requestTitle} for {m.doneeName ?? "donee"} <span className="font-mono text-[11px]">+{m.doneePhone}</span></p>
                </td>
                <td className="px-3 py-2.5">
                  <StatusBadge label={label} tone={tone} />
                  {m.replyDeadline && !DONE.includes(m.status) && (
                    <p className="mt-1 text-[11px] text-slate-500">Reply by {waWhen(m.replyDeadline)}</p>
                  )}
                  {m.cancelReason && <p className="mt-1 max-w-[200px] text-[11px] text-slate-500">{m.cancelReason}</p>}
                </td>
                <td className="max-w-[260px] whitespace-pre-wrap px-3 py-2.5 text-[13px]">
                  <p className="text-[12px] text-slate-500">{handoverText(m)}</p>
                  {m.deliveryAddress && <p className="mt-1">{m.deliveryAddress}</p>}
                  {m.dropoffAt && <p className="mt-1">Drop-off: {waWhen(m.dropoffAt)}</p>}
                  {m.courierName && <p className="mt-1">{m.courierName} · {m.trackingNumber}</p>}
                  {m.receivedPhotoUrl && <a href={m.receivedPhotoUrl} target="_blank" rel="noreferrer" className="mt-1 block text-[#d9467a] underline">Received photo</a>}
                  {m.certificateNumber && <p className="mt-1 text-[12px]">🏅 Certificate {m.certificateNumber}</p>}
                </td>
                <td className="px-3 py-2.5">{waWhen(m.updatedAt)}</td>
                <td className="space-y-2 px-3 py-2.5">
                  {canShip && editing?.id !== m.id && (
                    <Button size="sm" onClick={() => { setEditing({ id: m.id, kind: "ship" }); setCourier(m.courierName ?? ""); setTracking(m.trackingNumber ?? ""); }}>
                      {m.status === "SHIPPED" ? "Edit tracking" : m.matchType === "INVENTORY" ? "Shipped" : "Enter tracking"}
                    </Button>
                  )}
                  {canDrop && editing?.id !== m.id && (
                    <Button size="sm" onClick={() => { setEditing({ id: m.id, kind: "dropoff" }); setWhen(""); }}>
                      {m.status === "DROPOFF_SCHEDULED" ? "Change time" : "Drop-off scheduled"}
                    </Button>
                  )}
                  {editing?.id === m.id && editing.kind === "ship" && (
                    <div className="flex w-[200px] flex-col gap-1.5">
                      <input placeholder="Courier name" value={courier} onChange={(e) => setCourier(e.target.value)} className="rounded-md border px-2 py-1 text-sm" />
                      <input placeholder="Tracking number" value={tracking} onChange={(e) => setTracking(e.target.value)} className="rounded-md border px-2 py-1 text-sm" />
                      <div className="flex gap-1.5">
                        <Button size="sm" disabled={busy || !courier.trim() || !tracking.trim()}
                          onClick={() => run(() => waShipMatch(m.id, { courierName: courier, trackingNumber: tracking }),
                            "Saved. The donee got the tracking details.", "Could not save the tracking.")}>Save</Button>
                        <Button size="sm" variant="outline" onClick={() => setEditing(null)}>Back</Button>
                      </div>
                    </div>
                  )}
                  {editing?.id === m.id && editing.kind === "dropoff" && (
                    <div className="flex w-[220px] flex-col gap-1.5">
                      <p className="text-[11px] text-slate-500">Agree the day and time with the donor in the Inbox first.</p>
                      <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="rounded-md border px-2 py-1 text-sm" />
                      <div className="flex gap-1.5">
                        <Button size="sm" disabled={busy || !when}
                          onClick={() => run(() => waDropoffMatch(m.id, new Date(when).toISOString()),
                            "Drop-off fixed. The donor and the donee were told.", "Could not save the drop-off.")}>Save</Button>
                        <Button size="sm" variant="outline" onClick={() => setEditing(null)}>Back</Button>
                      </div>
                    </div>
                  )}
                  {!DONE.includes(m.status) && <Button size="sm" variant="outline" onClick={() => cancel(m.id)}>Cancel</Button>}
                </td>
              </tr>
            );
          })}
        </WhatsAppTable>
      </section>
    </div>
  );
}
