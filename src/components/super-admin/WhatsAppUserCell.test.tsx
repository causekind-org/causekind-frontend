import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import type { SaUserSummary, SaWhatsAppInfo } from "@/lib/api";
import { saTheme } from "./saTheme";
import { WhatsAppUserCell } from "./WhatsAppUserCell";

const none: SaWhatsAppInfo = {
  numberVerified: false, accountMade: null, usesWhatsApp: false, lastMessageAt: null, step: null, otp: null, otpAt: null,
};

function text(info: Partial<SaWhatsAppInfo> | null) {
  const user: SaUserSummary = {
    id: 1, fullName: "A", email: null, phone: null, role: "DONOR", city: null, active: true, suspended: false, registeredAt: null,
    whatsappInfo: info && { ...none, ...info },
  };
  return render(<WhatsAppUserCell user={user} t={saTheme(false)} />).container.textContent;
}

describe("Users table, WhatsApp column", () => {
  it("shows only the latest thing, from OTP to verified to messages to the step", () => {
    expect(text({ otp: "RECEIVED" })).toBe("OTP received");
    expect(text({ otp: "ENTERED", numberVerified: true })).toBe("Number verified");
    expect(text({ numberVerified: true, usesWhatsApp: true })).toBe("Messaged us");
    expect(text({ numberVerified: true, usesWhatsApp: true, accountMade: "DONEE" })).toBe("Registered as donee");
    expect(text({ numberVerified: true, usesWhatsApp: true, accountMade: "DONEE", step: "Video pending" })).toBe("Video pending");
  });

  it("says when a proven number was changed, before anything older", () => {
    expect(text({ numberChanged: true, usesWhatsApp: true, accountMade: "DONOR" })).toBe("Number changed, not verified");
  });

  it("shows when they last messaged", () => {
    expect(text({ usesWhatsApp: true, lastMessageAt: "2026-12-29T08:54:00Z" })).toMatch(/^Messaged us29 Dec, 2:24/);
  });

  it("shows a dash for nothing and for an older backend", () => {
    expect(text({})).toBe("—");
    expect(text(null)).toBe("—");
  });
});
