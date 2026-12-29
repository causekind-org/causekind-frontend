import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = {
  getSession: vi.fn(), sendPhoneCode: vi.fn(), confirmPhoneCode: vi.fn(), confirmPhoneProof: vi.fn(),
};
vi.mock("@/lib/api", () => ({
  getSession: () => api.getSession(),
  sendPhoneCode: (p: string) => api.sendPhoneCode(p),
  confirmPhoneCode: (c: string) => api.confirmPhoneCode(c),
  confirmPhoneProof: (r: string, c: string) => api.confirmPhoneProof(r, c),
}));
const auth = { user: { email: "asha@test.com", role: "DONOR" } as { email: string; role: string } | null, logout: vi.fn(), updateUser: vi.fn() };
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { PhoneVerificationGate } from "./PhoneVerificationGate";
import { usePhoneCode } from "./usePhoneCode";

beforeAll(() => {
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  document.elementFromPoint = vi.fn(() => null);
});
beforeEach(() => vi.clearAllMocks());

const typeCode = (code: string) =>
  fireEvent.change(screen.getByLabelText(/six digit verification code/i), { target: { value: code } });

describe("PhoneVerificationGate", () => {
  it("shows nothing when the server does not require it", async () => {
    api.getSession.mockResolvedValue({ authenticated: true, phone: "+919822200001", phoneVerificationRequired: false });
    render(<PhoneVerificationGate />);
    await act(async () => {});
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows nothing when the session check fails", async () => {
    api.getSession.mockRejectedValue(new Error("offline"));
    render(<PhoneVerificationGate />);
    await act(async () => {});
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("cannot be closed, sends the code and goes away once verified", async () => {
    api.getSession.mockResolvedValue({ authenticated: true, phone: "+91 98222-00001", phoneVerificationRequired: true });
    api.sendPhoneCode.mockResolvedValue({ code: "SENT", message: "" });
    api.confirmPhoneCode.mockResolvedValue({ code: "VERIFIED", message: "" });
    render(<PhoneVerificationGate />);
    const input = await screen.findByLabelText("WhatsApp number");
    expect(input).toHaveValue("9822200001");
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /send code on whatsapp/i }));
    await waitFor(() => expect(api.sendPhoneCode).toHaveBeenCalledWith("+919822200001"));
    await screen.findByLabelText(/six digit verification code/i);
    typeCode("123456");
    await waitFor(() => expect(api.confirmPhoneCode).toHaveBeenCalledWith("123456"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 3000 });
  });

  it("offers log out and support", async () => {
    api.getSession.mockResolvedValue({ authenticated: true, phone: "+919822200001", phoneVerificationRequired: true });
    render(<PhoneVerificationGate />);
    fireEvent.click(await screen.findByRole("button", { name: "Log out" }));
    expect(auth.logout).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: /support@causekind.com/i })).toBeInTheDocument();
  });
});

describe("usePhoneCode", () => {
  const call = vi.fn();
  let result: unknown = "pending";
  function Page() {
    const { run, phoneCodeDialog } = usePhoneCode();
    return <><button onClick={() => { void run((p) => call(p)).then((r) => { result = r; }); }}>go</button>{phoneCodeDialog}</>;
  }
  beforeEach(() => { result = "pending"; call.mockReset(); });

  it("passes a normal answer straight through", async () => {
    call.mockResolvedValue({ email: "a@test.com" });
    render(<Page />);
    fireEvent.click(screen.getByText("go"));
    await waitFor(() => expect(result).toEqual({ email: "a@test.com" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks for the code and repeats the call with the proof", async () => {
    call.mockResolvedValueOnce({ needsPhoneCode: true, requestId: "req-1", phoneHint: "******0001" })
      .mockResolvedValueOnce({ email: "a@test.com" });
    api.confirmPhoneProof.mockResolvedValue({ code: "VERIFIED", message: "" });
    render(<Page />);
    fireEvent.click(screen.getByText("go"));
    await screen.findByText("******0001");
    typeCode("654321");
    await waitFor(() => expect(result).toEqual({ email: "a@test.com" }), { timeout: 3000 });
    expect(api.confirmPhoneProof).toHaveBeenCalledWith("req-1", "654321");
    expect(call).toHaveBeenLastCalledWith("req-1");
  });

  it("drops a stale welcome flag while the code is asked (28 Dec)", async () => {
    sessionStorage.setItem("ck_welcome_pending", "1");
    call.mockResolvedValue({ needsPhoneCode: true, requestId: "req-1", phoneHint: "******0001" });
    render(<Page />);
    fireEvent.click(screen.getByText("go"));
    await screen.findByText("******0001");
    expect(sessionStorage.getItem("ck_welcome_pending")).toBeNull();
  });

  it("going back resolves to null without repeating the call", async () => {
    call.mockResolvedValue({ needsPhoneCode: true, requestId: "req-1", phoneHint: "******0001" });
    render(<Page />);
    fireEvent.click(screen.getByText("go"));
    fireEvent.click(await screen.findByRole("button", { name: /go back/i }));
    await waitFor(() => expect(result).toBeNull());
    expect(call).toHaveBeenCalledTimes(1);
  });
});
