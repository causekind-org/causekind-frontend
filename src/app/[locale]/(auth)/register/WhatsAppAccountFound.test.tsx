import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import fs from "node:fs";
import RegisterPage from "./page";
import { ApiError, forgotPassword, initiateRegistration } from "@/lib/api";
import { uiKey } from "@/lib/uiText/key";

/** Sign-up with the email of an account made by the WhatsApp chat (owner, 2026-12-30). */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("role=DONOR"),
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, isLoading: false, setUser: vi.fn() }) }));
vi.mock("@/lib/api", () => {
  class ApiError extends Error {
    constructor(public status: number, message: string, public data?: unknown) { super(message); }
  }
  return {
    ApiError, registerNgo: vi.fn(), registerNgoWithGoogle: vi.fn(), initiateRegistration: vi.fn(), verifyRegistrationOtp: vi.fn(),
    resendRegistrationOtp: vi.fn(), googleAuth: vi.fn(), googleComplete: vi.fn(), forgotPassword: vi.fn(),
  };
});
vi.mock("@/hooks/useLocations", () => ({
  useLocations: () => ({ countries: [{ value: "IN", label: "India" }], states: [], cities: [], dialCodes: [{ value: "IN", label: "India (+91)", phonecode: "91" }] }),
}));
vi.mock("@/lib/lazyGoogleLogin", () => ({ useGoogleLogin: () => vi.fn() }));

beforeAll(() => {
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.scrollTo = vi.fn();
  global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ country_code: "IN" }) });
});
beforeEach(() => { vi.mocked(initiateRegistration).mockReset(); vi.mocked(forgotPassword).mockReset(); });

async function signUp(error: Error) {
  vi.mocked(initiateRegistration).mockRejectedValue(error);
  render(<RegisterPage />);
  const type = (id: string, value: string) => fireEvent.change(document.getElementById(id)!, { target: { value } });
  type("fullName", "Asha Rao");
  type("email", "Asha@Example.com");
  await waitFor(() => expect(document.body.textContent).toContain("+91"));
  type("phone", "9876543210");
  type("password", "GoodPass123!");
  const city = document.querySelector<HTMLInputElement>('input[placeholder*="ity"]');
  if (city) fireEvent.change(city, { target: { value: "Pune" } });
  fireEvent.submit(document.querySelector("form")!);
  await waitFor(() => expect(initiateRegistration).toHaveBeenCalled());
}

const taken = (code?: string) => new ApiError(400, "Email already registered", { message: "Email already registered", code });

describe("Sign-up with an email from WhatsApp", () => {
  it("offers to set a password and sends the link", async () => {
    vi.mocked(forgotPassword).mockResolvedValue({ message: "ok" });
    await signUp(taken("WHATSAPP_ACCOUNT"));
    expect(await screen.findByText("You already have an account from WhatsApp")).toBeInTheDocument();
    expect(forgotPassword).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Set a password" }));
    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(forgotPassword).toHaveBeenCalledWith("asha@example.com");
  });

  it("says why when the link could not be sent, and can be tried again", async () => {
    vi.mocked(forgotPassword).mockRejectedValue(new Error("Please complete the check"));
    await signUp(taken("WHATSAPP_ACCOUNT"));
    fireEvent.click(await screen.findByRole("button", { name: "Set a password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Please complete the check");
    expect(screen.getByRole("button", { name: "Set a password" })).toBeEnabled();
  });

  it("goes away for another email", async () => {
    await signUp(taken("WHATSAPP_ACCOUNT"));
    fireEvent.click(await screen.findByRole("button", { name: "Use another email" }));
    expect(screen.queryByText("You already have an account from WhatsApp")).toBeNull();
    expect(document.getElementById("email")).toHaveValue("");
  });

  it("is not shown for a website account", async () => {
    await signUp(taken());
    expect(await screen.findByText(/emailAlreadyRegistered|Email already registered/)).toBeInTheDocument();
    expect(screen.queryByText("You already have an account from WhatsApp")).toBeNull();
  });

  it("has every text in English, Hindi and Marathi", () => {
    const texts = [...fs.readFileSync("src/components/auth/WhatsAppAccountFound.tsx", "utf8").matchAll(/<UiText>([^<{]+)<\/UiText>/g)].map((m) => m[1]);
    expect(texts.length).toBeGreaterThan(7);
    for (const lang of ["en", "hi", "mr"]) {
      const ui = JSON.parse(fs.readFileSync(`messages/${lang}.json`, "utf8")).ui;
      for (const text of texts) expect(ui[uiKey(text)], `${lang}: ${text}`).toBeTruthy();
    }
  });
});
