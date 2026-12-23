import { describe, expect, it } from "vitest";
import { NAV, NAV_GROUPS, SECTION_CAPABILITY, isSectionKey, superAdminRedirectTarget } from "./consoleSections";
import { CAPABILITY_GROUPS } from "@/components/super-admin/AdminPermissionsPanel";

const grantable = new Set(CAPABILITY_GROUPS.flatMap((g) => g.capabilities));

describe("console sections", () => {
  it("gives every section a permission that User Access can grant", () => {
    for (const { key } of NAV) {
      const cap = SECTION_CAPABILITY[key];
      expect(cap, key).toBeTruthy();
      expect(grantable.has(cap), `${key} needs ${cap}, which User Access does not offer`).toBe(true);
    }
  });

  it("puts every section in a sidebar group", () => {
    for (const n of NAV) expect(NAV_GROUPS as readonly string[]).toContain(n.group);
  });

  it("lists each permission once in User Access", () => {
    const all = CAPABILITY_GROUPS.flatMap((g) => g.capabilities);
    expect(new Set(all).size).toBe(all.length);
  });

  it("recognises only real section keys from the URL", () => {
    expect(isSectionKey("overview")).toBe(true);
    expect(isSectionKey("sql")).toBe(true);
    expect(isSectionKey("nope")).toBe(false);
    expect(isSectionKey(null)).toBe(false);
  });

  it("sends old /super-admin links to the same page in the admin console", () => {
    expect(superAdminRedirectTarget("")).toBe("/admin/dashboard");
    expect(superAdminRedirectTarget("?section=money")).toBe("/admin/dashboard?section=money");
    expect(superAdminRedirectTarget("?section=sql")).toBe("/admin/dashboard?section=sql");
    expect(superAdminRedirectTarget("?section=website-assessment")).toBe("/admin/dashboard?tab=website-assessment");
    expect(superAdminRedirectTarget("?section=javascript:alert(1)")).toBe("/admin/dashboard");
  });
});
