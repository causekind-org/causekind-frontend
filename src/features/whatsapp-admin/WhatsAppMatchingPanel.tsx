"use client";

import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { useEntityUpdates } from "@/hooks/useEntityUpdates";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import {
  waAssignMatch, waCancelMatch, waDropoffMatch, waMatchRequests, waMatches, waMatchStock, waShipMatch,
  invalidateRequestCache, type WhatsAppMatch, type WhatsAppMatchSource, type WhatsAppMatchType, type WhatsAppOpenRequest, type WhatsAppStockItem,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { StatusBadge, type StatusTone } from "@/components/staff/primitives";
import { WhatsAppConfirmDialog } from "./WhatsAppConfirmDialog";
import { SourceLabel, WhatsAppSelect, WhatsAppTable, waWhen, waPhone } from "./WhatsAppAdminBits";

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
  if (m.matchType === "INVENTORY") return `From CauseKind inventory · ${m.courierPaidBy === "DONOR" ? "donor pays courier"
    : m.doneePaysCourier === false ? "nobody has agreed to pay the courier yet" : "donee pays courier"}`;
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
export function WhatsAppMatchingPanel({ inventoryOnly = false }: {
  /** In the main admin: only items at the CauseKind centre; "donor gives directly" stays a WhatsApp route. */
  inventoryOnly?: boolean;
}) {
  const first = inventoryOnly ? 1 : 2; // the "where is the item?" step is left out
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [type, setType] = useState<WhatsAppMatchType>("INVENTORY");
  const [stock, setStock] = useState<WhatsAppStockItem[]>([]);
  const [requests, setRequests] = useState<WhatsAppOpenRequest[]>([]);
  const [matches, setMatches] = useState<WhatsAppMatch[]>([]);
  const [itemId, setItemId] = useState<number | null>(null);
  const [requestId, setRequestId] = useState<number | null>(null);
  // null = the most that can be sent; otherwise what was typed (may be empty while typing).
  const [qty, setQty] = useState<string | null>(null);
  const [filter, setFilter] = useState("open");
  const [source, setSource] = useState<"all" | WhatsAppMatchSource>("all");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: number; kind: "ship" | "dropoff" } | null>(null);
  const [courier, setCourier] = useState("");
  const [tracking, setTracking] = useState("");
  const [when, setWhen] = useState("");

  const load = useCallback(() => {
    Promise.all([waMatchStock(type), waMatchRequests(), waMatches()])
      .then(([s, r, m]) => { setStock(s); setRequests(r); setMatches(m); })
      .catch(() => toast.error("Could not load matching."));
  }, [type]);
  useEffect(load, [load]);
  useWhatsAppAutoRefresh(load);
  // A website donee's answer arrives at once; the timer above covers the WhatsApp side.
  useEntityUpdates(["INVENTORY_MATCH"], () => { invalidateRequestCache(); load(); });

  const item = stock.find((s) => s.id === itemId) ?? null;
  const req = requests.find((r) => r.id === requestId) ?? null;
  const maxQty = item && req ? Math.min(item.available, req.remaining) : 1;
  const quantity = qty === null ? maxQty : Number(qty);
  const quantityOk = Number.isInteger(quantity) && quantity >= 1 && quantity <= maxQty;
  const shown = useMemo(() => matches.filter((m) => m.matchType === type
    && (filter === "all" || (filter === "open") !== DONE.includes(m.status))), [matches, filter, type]);

  function switchType(t: WhatsAppMatchType) {
    setType(t); setItemId(null); setRequestId(null); setQty(null); setEditing(null);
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
    if (!item || !req || !quantityOk) return;
    setBusy(true);
    try {
      const m = await waAssignMatch({ itemDonationId: item.id, requestId: req.id, quantity });
      const who = type === "DIRECT" ? "donor" : "donee";
      if (m.doneeSource === "WEBSITE") toast.success("Assigned. The donee was told on the website and by email.");
      else if (m.messageSent) toast.success(`Assigned. The ${who} was messaged on WhatsApp.`);
      else toast.error(`Assigned, but the WhatsApp message to the ${who} could not be sent. Try the Inbox.`);
      setItemId(null); setRequestId(null); setQty(null);
      load();
    } catch (e) {
      toast.error(errorText(e, "Could not assign."));
    } finally {
      setBusy(false);
    }
  }

  function cancel(id: number) {
    setCancelId(id);
  }

  async function cancelMatch(id: number, reason: string) {
    await waCancelMatch(id, reason);
    toast.success("Match cancelled. The item is free again.");
    load();
  }

  const pick = "cursor-pointer border-t align-top hover:bg-[var(--wa-soft,#fdf2f6)]";
  const picked = "bg-[var(--wa-picked,#fbe3ec)]";
  // The donor-gives-directly route stays WhatsApp only.
  const usable = requests.filter((r) => type === "INVENTORY" ? source === "all" || (r.source ?? "WHATSAPP") === source : r.source !== "WEBSITE");
  const verified = usable.filter((r) => r.verified);
  const unverified = usable.length - verified.length;
  const card = (t: WhatsAppMatchType, emoji: string, title: string, lines: string[]) => (
    <button type="button" onClick={() => switchType(t)} aria-pressed={type === t}
      className={`flex-1 rounded-xl border p-4 text-left transition ${type === t
        ? "border-[#d9467a] bg-[#fdf0f4] ring-2 ring-[#d9467a]/30" : "border-[color:var(--wa-line)] bg-white hover:bg-[#fdf6f9]"}`}>
      <p className="flex items-center gap-2 text-base font-semibold"><span className="text-xl">{emoji}</span>{title}
        {type === t && <span className="ml-auto rounded-full bg-[var(--wa-selected,#d9467a)] px-2.5 text-[11px] font-bold leading-5 text-white">Selected</span>}
      </p>
      <ul className="mt-2 space-y-0.5 text-[13px] text-[color:var(--st-text-2)]">{lines.map((l) => <li key={l}>• {l}</li>)}</ul>
    </button>
  );

  return (
    <div className="space-y-8">
      {cancelId !== null && (
        <WhatsAppConfirmDialog title="Cancel this match?"
          message="The item becomes free to give to someone else. The donor and the donee who were already messaged will be told that it is cancelled, but not the reason."
          reasonLabel="Why is it cancelled? (only our team sees this)" confirmLabel="Yes, cancel match"
          onConfirm={(reason) => cancelMatch(cancelId, reason)} onClose={() => setCancelId(null)} />
      )}
      {!inventoryOnly && <section className="space-y-2">
        <h2 className="text-lg font-semibold">Step 1 · Where is the item?</h2>
        <p className="text-sm text-[color:var(--st-text-2)]">
          When donating on WhatsApp, each donor chose one of these. Pick the same one here.
        </p>
        <div className="flex flex-col gap-3 md:flex-row">
          {card("INVENTORY", "🏬", "CauseKind inventory", [
            "Donor tapped: \"CauseKind inventory\"",
            "Item is already with us (marked Received on Items)",
            "We ship it. The donee pays the courier, or the donor if the donee can't",
          ])}
          {card("DIRECT", "🤝", "Donor gives directly", [
            "Donor tapped: \"Give directly\"",
            "Donor still has the item",
            "Donor drops it off (within 10 km) or sends it by courier",
          ])}
        </div>
      </section>}

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Step {first} · Pick the item</h2>
          <p className="text-sm text-[color:var(--st-text-2)]">
            {type === "INVENTORY" ? "Items in our inventory, ready to send." : "Items donors still have and will hand over themselves."}
          </p>
          <WhatsAppTable narrow={inventoryOnly} head={["Item", "Left", "Donor"]} empty={stock.length === 0}>
            {stock.map((s) => (
              <tr key={s.id} className={`${pick} ${s.id === itemId ? picked : ""}`} onClick={() => { setItemId(s.id); setQty(null); }}>
                <td className="px-3 py-2.5"><span className="font-medium">#{s.id} {s.itemName}</span><SourceLabel source={s.source} />
                  <p className="text-[12px] text-slate-500">{s.condition ?? ""}</p></td>
                <td className="whitespace-nowrap px-3 py-2.5">{s.available} of {s.quantity}</td>
                <td className="px-3 py-2.5 text-[13px]">{s.donorName ?? "—"}{s.donorCity ? `, ${s.donorCity}` : ""}</td>
              </tr>
            ))}
          </WhatsAppTable>
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Step {first + 1} · Pick the donee request</h2>
          <p className="text-sm text-[color:var(--st-text-2)]">
            Approved requests only, longest waiting first.
            {unverified > 0 && <> <b className="text-amber-700">{unverified} waiting for approval</b>{inventoryOnly ? "." : " in Items → Donee requests."}</>}
          </p>
          {type === "INVENTORY" && (
            <WhatsAppSelect label="Requests from" value={source}
              onChange={(v) => { setSource(v as "all" | WhatsAppMatchSource); setRequestId(null); setQty(null); }}
              options={[["all", "Website and WhatsApp"], ["WEBSITE", "Website"], ["WHATSAPP", "WhatsApp"]]} />
          )}
          <WhatsAppTable narrow={inventoryOnly} head={["Request", "Needs", "Donee", inventoryOnly ? "Since" : "Waiting"]} empty={verified.length === 0}>
            {verified.map((r) => (
              <tr key={r.id} className={`${pick} ${r.id === requestId ? picked : ""}`} onClick={() => { setRequestId(r.id); setQty(null); }}>
                <td className="px-3 py-2.5"><span className="font-medium">#{r.id} {r.title}</span><SourceLabel source={r.source} />
                  <p className="text-[12px] text-slate-500">{[r.category, r.urgency].filter(Boolean).join(" · ")}</p></td>
                <td className="whitespace-nowrap px-3 py-2.5">{r.remaining} of {r.quantity}</td>
                <td className="px-3 py-2.5 text-[13px]">{r.doneeName ?? "—"}{r.city && r.city !== "-" ? `, ${r.city}` : ""}
                  {r.doneePaysCourier != null && <p className={`text-[12px] ${r.doneePaysCourier ? "text-slate-500" : "font-semibold text-amber-700"}`}>
                    {r.doneePaysCourier ? "Will pay courier" : "Can't pay courier"}</p>}</td>
                <td className={`px-3 py-2.5 ${inventoryOnly ? "text-[12px]" : "whitespace-nowrap"}`}>{waWhen(r.createdAt)}</td>
              </tr>
            ))}
          </WhatsAppTable>
        </div>
      </section>

      <section className="flex flex-wrap items-end gap-3 rounded-xl border-2 border-[color:var(--wa-assign,#f0b5ca)] bg-white p-4">
        <div className="min-w-[240px] flex-1 text-sm">
          <p className="font-semibold">Step {first + 2} · Assign</p>
          <p className="mt-1">
            {inventoryOnly ? "" : type === "INVENTORY" ? "🏬 " : "🤝 "}{item ? <b>#{item.id} {item.itemName}</b> : <span className="text-slate-400">pick an item</span>}
            {" → "}{req ? <b>#{req.id} {req.title} ({req.doneeName ?? "donee"})</b> : <span className="text-slate-400">pick a request</span>}
          </p>
          <p className="mt-1 text-[12px] text-slate-500">
            What happens next: {type === "DIRECT"
              ? "the donor is asked on WhatsApp if they still have it, then drop-off or courier. Each side has 48 hours to reply."
              : `the donee is asked${!req ? "" : req.source === "WEBSITE" ? " on the website and by email" : " on WhatsApp"} to accept, then you ship it and add tracking below.`}
          </p>
          {type === "INVENTORY" && req?.doneePaysCourier === false && (
            <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
              This donee can&apos;t pay the courier, so we ask the donor. If the donor says no too, the match ends: the item stays in our stock and the request stays open.
            </p>
          )}
        </div>
        <label className="text-sm">
          Quantity
          <input type="number" min={1} max={maxQty} disabled={!item || !req}
            value={item && req ? qty ?? String(maxQty) : ""} onChange={(e) => setQty(e.target.value)}
            className="ml-2 w-20 rounded-md border px-2 py-1" />
          {item && req && <span className="ml-2 text-[12px] text-slate-500">of {maxQty}</span>}
        </label>
        <Button disabled={!item || !req || !quantityOk || busy} onClick={assign}>Assign</Button>
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-lg font-semibold">Matches{inventoryOnly ? "" : ` (${type === "INVENTORY" ? "🏬 CauseKind inventory" : "🤝 donor gives directly"})`}</h2>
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
                  {m.donorPhone && <span className="font-mono text-[11px]"> {waPhone(m.donorPhone)}</span>}<SourceLabel source={m.donorSource} />
                  <p>→ {m.requestTitle} for {m.doneeName ?? "donee"} {m.doneePhone && <span className="font-mono text-[11px]">{waPhone(m.doneePhone)}</span>}<SourceLabel source={m.doneeSource} /></p>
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
                  {(m.doneePaysCourier != null || m.donorOffersCourier != null) && (
                    <p className="text-[12px] text-slate-500">
                      {m.doneePaysCourier != null && `Donee: ${m.doneePaysCourier ? "will pay courier" : "can't pay courier"}`}
                      {m.doneePaysCourier != null && m.donorOffersCourier != null && " · "}
                      {m.donorOffersCourier != null && `Donor: ${m.donorOffersCourier ? "can pay courier" : "won't pay courier"}`}
                    </p>
                  )}
                  {m.deliveryAddress && <p className="mt-1">{m.deliveryAddress}</p>}
                  {m.dropoffAt && <p className="mt-1">Drop-off: {waWhen(m.dropoffAt)}</p>}
                  {m.courierName && <p className="mt-1">{m.courierName} · {m.trackingNumber}</p>}
                  {m.receivedPhotoUrl && <a href={m.receivedPhotoUrl} target="_blank" rel="noreferrer" className="mt-1 block text-[color:var(--wa-accent,#d9467a)] underline">Received photo</a>}
                  {m.certificateNumber && <p className="mt-1 text-[12px]">{inventoryOnly ? "" : "🏅 "}Certificate {m.certificateNumber}</p>}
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
