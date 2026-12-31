/**
 * The console's section keys, on their own so the /super-admin redirect page does not have to
 * download the whole console. consoleSections.test.ts checks the list against NAV.
 */
export const SECTION_KEYS: readonly string[] = [
  "overview",
  "directory",
  "users",
  "user-journey",
  "ngos",
  "cases",
  "disputes",
  "interventions",
  "website-assessment",
  "mail-center",
  "communications",
  "whatsapp",
  "crm",
  "donations",
  "money",
  "monthly-gifts",
  "fundraisers",
  "campaigns",
  "item-requests",
  "item-listings",
  "matches",
  "admin-permissions",
  "crm-staff",
  "whatsapp-staff",
  "signup-blocks",
  "governance",
  "operations",
  "audit-log",
  "sql",
];

/**
 * Where an old /super-admin link goes in the one admin console.
 * Website Assessment is the console's own tab; every other section keeps its
 * key as ?section=. Anything else lands on the console's start page.
 */
export function superAdminRedirectTarget(search: string): string {
  const section = new URLSearchParams(search).get("section");
  if (section === "website-assessment") return "/admin/dashboard?tab=website-assessment";
  if (section && SECTION_KEYS.includes(section)) return `/admin/dashboard?section=${section}`;
  return "/admin/dashboard";
}
