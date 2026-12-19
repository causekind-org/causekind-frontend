import { describe, expect, it } from "vitest";
import { isStaffConsolePath, isWhatsAppAdminPath } from "./AdminRedirect";

describe("WhatsApp admin path (kept out of the admin redirects)", () => {
  it("matches /whatsapp-admin with or without a locale", () => {
    for (const p of ["/whatsapp-admin", "/whatsapp-admin/x", "/en/whatsapp-admin", "/hi/whatsapp-admin/"]) {
      expect(isWhatsAppAdminPath(p)).toBe(true);
      expect(isStaffConsolePath(p)).toBe(true);
    }
  });

  it("does not match other pages", () => {
    for (const p of ["/", "/admin/dashboard", "/whatsapp-administrator", "/en/whatsapp"]) {
      expect(isWhatsAppAdminPath(p)).toBe(false);
    }
    expect(isStaffConsolePath("/crm")).toBe(true);
  });
});

describe("admin page previews", () => {
  it("lets the admin form's phone preview show the public page", async () => {
    const { isPreviewPath } = await import("./AdminRedirect");
    expect(isPreviewPath("/preview/campaign")).toBe(true);
    expect(isPreviewPath("/hi/preview/campaign")).toBe(true);
    expect(isPreviewPath("/sahas/preview")).toBe(false);
  });
});
