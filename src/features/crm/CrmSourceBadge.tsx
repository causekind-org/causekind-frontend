import { Badge } from "@/components/ui/badge";

export const LEAD_SOURCES = [
  ["instagram", "Instagram", "bg-pink-100 text-pink-800"],
  ["facebook", "Facebook", "bg-blue-100 text-blue-800"],
  ["meta", "Meta", "bg-indigo-100 text-indigo-800"],
  ["youtube", "YouTube", "bg-red-100 text-red-800"],
  ["twitter", "X (Twitter)", "bg-slate-200 text-slate-900"],
  ["website", "Website", "bg-amber-100 text-amber-900"],
  ["chatgpt", "ChatGPT", "bg-emerald-100 text-emerald-800"],
  ["linkedin", "LinkedIn", "bg-sky-100 text-sky-800"],
  ["whatsapp", "WhatsApp", "bg-green-100 text-green-800"],
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number][0];

export const roleLabel = (role: string) => (role === "DONOR" ? "Donor" : role === "NGO_PARTNER" ? "NGO" : "Donee");

export function SourceBadge({ source }: { source: LeadSource }) {
  const [, label, colour] = LEAD_SOURCES.find((s) => s[0] === source)!;
  return <Badge className={colour}>{label}</Badge>;
}
