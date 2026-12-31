"use client";

import { useState } from "react";
import { Loader2, Users } from "lucide-react";
import type { WhatsAppCampaignPerson, WhatsAppPersonKind } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { waPhone } from "./WhatsAppAdminBits";

const SHOWN = 200;

const KINDS: Record<WhatsAppPersonKind, [label: string, colour: string]> = {
  DONOR: ["Donor", "bg-emerald-100 text-emerald-800"],
  DONEE: ["Donee", "bg-sky-100 text-sky-800"],
  NGO: ["NGO", "bg-violet-100 text-violet-800"],
  REPRESENTATIVE: ["Representative", "bg-stone-200 text-stone-700"],
  TEAM: ["Team", "bg-stone-200 text-stone-700"],
  GUEST: ["Guest", "bg-stone-100 text-stone-600"],
};

/** "Donor", "Guest donated": what the list shows, also for the search. */
const kindText = (p: WhatsAppCampaignPerson) =>
  `${p.kind ? KINDS[p.kind]?.[0] ?? p.kind : ""}${p.donated ? " donated" : ""}`.trim();

function Tag({ children, colour }: { children: string; colour: string }) {
  return <span className={`mr-1.5 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${colour}`}>{children}</span>;
}

/** Who a campaign goes to, by name and full number (owner, 2026-12-26). `backup`: the word for people without a name, null when no name is used.
 *  `cause`: donors of one cause, who are opted in by donating. */
export function WhatsAppCampaignPeople({ load, backup, cause, disabled }: {
  load: () => Promise<WhatsAppCampaignPerson[]>; backup: string | null; cause: boolean; disabled?: boolean;
}) {
  const [people, setPeople] = useState<WhatsAppCampaignPerson[] | null>(null);
  const [state, setState] = useState<"closed" | "loading" | "open" | string>("closed");
  const [q, setQ] = useState("");

  async function open() {
    setState("loading");
    try {
      setPeople(await load());
      setState("open");
    } catch (e) {
      setPeople(null);
      setState(e instanceof Error && e.message ? e.message : "Could not load the people.");
    }
  }

  if (state !== "open" || !people) {
    const failed = state !== "closed" && state !== "loading" && state !== "open";
    return (
      <div className="mt-3">
        <Button type="button" size="sm" variant="outline" disabled={disabled || state === "loading"} onClick={open}>
          {state === "loading" ? <Loader2 className="size-3.5 animate-spin" /> : <Users className="size-3.5" />} See the people
        </Button>
        {failed && <p className="mt-1 text-sm text-red-700">{state}</p>}
      </div>
    );
  }

  const text = q.trim().toLowerCase(), digits = q.replace(/\D/g, "");
  const found = people.filter((p) => !text || p.name?.toLowerCase().includes(text) || kindText(p).toLowerCase().includes(text) || (digits !== "" && p.phone.includes(digits)));
  const leftOut = people.filter((p) => p.leftOut).length;
  const kinds = people.some((p) => p.kind);
  return (
    <div className="mt-3 rounded-md border">
      <div className="flex flex-wrap items-center gap-2 border-b p-2">
        <p className="mr-auto text-sm font-medium">
          {people.length} {people.length === 1 ? "person" : "people"}{leftOut > 0 && `, ${leftOut} will be left out`}
        </p>
        <Input className={kinds ? "h-8 w-64" : "h-8 w-56"} aria-label="Search the people" placeholder={kinds ? "Search name, number or type" : "Search name or number"} value={q} onChange={(e) => setQ(e.target.value)} />
        <Button type="button" size="sm" variant="ghost" onClick={() => setState("closed")}>Hide</Button>
      </div>
      {people.length === 0 ? <p className="p-3 text-sm text-muted-foreground">Nobody in this group can get a campaign yet.</p> : (
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs"><tr>
              <th className="px-3 py-2">Name</th>{kinds && <th className="px-3 py-2">Who they are</th>}<th className="px-3 py-2">Number</th>
              {backup !== null && <th className="px-3 py-2">Name in the message</th>}
              {leftOut > 0 && <th className="px-3 py-2">Note</th>}
            </tr></thead>
            <tbody>
              {found.slice(0, SHOWN).map((p) => (
                <tr key={p.phone} className="border-t">
                  <td className="px-3 py-1.5">
                    {p.nameFrom === "WHATSAPP" ? `~ ${p.name}` : p.name ?? <span className="text-muted-foreground">No name</span>}
                    {p.nameFrom === "TYPED" && <span className="ml-2 text-xs text-amber-700">number not verified</span>}
                  </td>
                  {kinds && (
                    <td className="px-3 py-1.5">
                      {p.kind && <Tag colour={KINDS[p.kind]?.[1] ?? KINDS.GUEST[1]}>{KINDS[p.kind]?.[0] ?? p.kind}</Tag>}
                      {p.donated && <Tag colour="bg-amber-100 text-amber-800">Donated</Tag>}
                    </td>
                  )}
                  <td className="px-3 py-1.5 font-mono text-xs">{waPhone(p.phone)}</td>
                  {backup !== null && <td className="px-3 py-1.5">{p.greeting ?? <span className="text-muted-foreground">{backup || "backup word"}</span>}</td>}
                  {leftOut > 0 && <td className="px-3 py-1.5 text-xs text-muted-foreground">{p.leftOut}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {found.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nobody matches.</p>}
        </div>
      )}
      <p className="border-t px-3 py-2 text-xs text-muted-foreground">
        {found.length > SHOWN && `Showing the first ${SHOWN} of ${found.length}; search to find others. `}
        {cause ? "Donors who sent STOP are not listed." : "Only people who agreed to WhatsApp messages are listed."} A name with ~ is the one in their own WhatsApp profile.
        {kinds && " Guest: no CauseKind account. Donated: gave money or an item at least once."}
      </p>
    </div>
  );
}
