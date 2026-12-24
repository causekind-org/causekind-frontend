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

describe("public cause pages for admins", () => {
  it("lets admins open a campaign or fundraiser page, but not its donate pages", async () => {
    const { isPublicCausePagePath } = await import("./AdminRedirect");
    expect(isPublicCausePagePath("/sahas/school-kits")).toBe(true);
    expect(isPublicCausePagePath("/hi/sahas/school-kits")).toBe(true);
    expect(isPublicCausePagePath("/fundraisers/45")).toBe(true);
    expect(isPublicCausePagePath("/monthly-pledge/food-hunger")).toBe(true);
    expect(isPublicCausePagePath("/monthly-pledge")).toBe(false);
    expect(isPublicCausePagePath("/sahas/school-kits/donate")).toBe(false);
    expect(isPublicCausePagePath("/fundraisers/45/donate")).toBe(false);
    expect(isPublicCausePagePath("/sahas")).toBe(false);
    expect(isPublicCausePagePath("/dashboard")).toBe(false);
  });
});
