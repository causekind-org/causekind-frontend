import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const auth = { user: { email: "a@test.com", role: "DONOR", fullName: "Gaurav Yadav" } as any, isLoading: false };
let path = "/";
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("next/navigation", () => ({ usePathname: () => path, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api", () => ({ getMyProfile: vi.fn().mockResolvedValue(null) }));
vi.mock("@/components/ngo-landing/NgoWelcomeView", () => ({ NgoWelcomeView: () => null }));

import { WelcomeOverlay, isAuthPagePath } from "./WelcomeOverlay";

function session(body: unknown) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => body }));
}

describe("WelcomeOverlay waits for a real sign-in (28 Dec)", () => {
  beforeEach(() => {
    path = "/";
    sessionStorage.setItem("ck_welcome_pending", "1");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it("shows once the server confirms the session", async () => {
    session({ authenticated: true, email: "a@test.com", role: "DONOR" });
    render(<WelcomeOverlay />);
    expect(await screen.findByText("Welcome back, Gaurav!")).toBeTruthy();
  });

  it("does not show from a stale saved sign-in, and drops the flag", async () => {
    session({ authenticated: false });
    render(<WelcomeOverlay />);
    await waitFor(() => expect(sessionStorage.getItem("ck_welcome_pending")).toBeNull());
    expect(screen.queryByText(/Welcome back/)).toBeNull();
  });

  it("never shows on the sign-in page, where a WhatsApp code may still be asked", async () => {
    path = "/en/login";
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    render(<WelcomeOverlay />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/Welcome back/)).toBeNull();
    expect(f).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("ck_welcome_pending")).toBe("1");
  });

  it("waits while the phone must be verified, and shows after it (2 Jan)", async () => {
    session({ authenticated: true, email: "a@test.com", role: "DONOR", phoneVerificationRequired: true });
    const before = auth.user;
    const { rerender } = render(<WelcomeOverlay />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/Welcome back/)).toBeNull();
    expect(sessionStorage.getItem("ck_welcome_pending")).toBe("1");

    session({ authenticated: true, email: "a@test.com", role: "DONOR", phoneVerificationRequired: false });
    auth.user = { ...before, phone: "+919822200001" }; // what updateUser does once the code is right
    rerender(<WelcomeOverlay />);
    expect(await screen.findByText("Welcome back, Gaurav!")).toBeTruthy();
    auth.user = before;
  });

  it("knows the sign-in and register pages", () => {
    expect(isAuthPagePath("/login")).toBe(true);
    expect(isAuthPagePath("/hi/register")).toBe(true);
    expect(isAuthPagePath("/donate/money")).toBe(false);
    expect(isAuthPagePath("/loginhelp")).toBe(false);
  });
});
