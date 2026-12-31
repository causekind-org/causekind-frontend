import { describe, expect, it } from "vitest";
import { NAV, NAV_GROUPS, SECTION_CAPABILITY, isSectionKey } from "./consoleSections";
import { SECTION_KEYS, superAdminRedirectTarget } from "./superAdminRedirect";
import { PAGE_GROUPS, rowChanges, rowLevel } from "@/components/super-admin/AdminPermissionsPanel";

const ROWS = PAGE_GROUPS.flatMap((g) => g.rows);
const grantable = new Set(ROWS.flatMap((r) => r.view));

describe("console sections", () => {
  it("gives every section a permission that User Access can grant", () => {
    for (const { key } of NAV) {
      const cap = SECTION_CAPABILITY[key];
      expect(cap, key).toBeTruthy();
      expect(grantable.has(cap), `${key} needs ${cap}, which User Access does not offer`).toBe(true);
    }
  });

  it("keeps the redirect page's own list of sections the same as the console's", () => {
    expect([...SECTION_KEYS].sort()).toEqual(NAV.map((n) => n.key as string).sort());
  });

  it("puts every section in a sidebar group", () => {
    for (const n of NAV) expect(NAV_GROUPS as readonly string[]).toContain(n.group);
  });

  it("lists each permission once in User Access", () => {
    const all = ROWS.flatMap((r) => [...r.view, ...(r.edit ?? [])]);
    expect(new Set(all).size).toBe(all.length);
  });

  it("sets a page row to View, Edit or No access", () => {
    const users = ROWS.find((r) => r.key === "users")!;
    expect(rowChanges(users, "VIEW")).toEqual({ USERS_VIEW: "VIEW", USER_READ: "VIEW", USERS_EDIT: "NONE", USER_SUSPEND: "NONE" });
    expect(rowLevel(users, rowChanges(users, "VIEW"))).toBe("VIEW");
    expect(rowLevel(users, rowChanges(users, "EDIT"))).toBe("EDIT");
    expect(rowLevel(users, rowChanges(users, "NONE"))).toBe("NONE");
    // Edit on the view part alone is still View until the edit part is granted too.
    expect(rowLevel(users, { USERS_VIEW: "EDIT", USER_READ: "EDIT" })).toBe("VIEW");
    // An older grant holding only part of the view side still shows as View.
    expect(rowLevel(users, { USERS_VIEW: "EDIT" })).toBe("VIEW");
    const sql = ROWS.find((r) => r.key === "sql")!;
    expect(rowLevel(sql, { SQL_CONSOLE: "EDIT" })).toBe("VIEW");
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
