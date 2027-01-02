import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = {
  getSession: vi.fn(), sendPhoneCode: vi.fn(), confirmPhoneCode: vi.fn(), confirmPhoneProof: vi.fn(),
  updateProfile: vi.fn(), getProfile: vi.fn(),
};
vi.mock("@/lib/api", () => ({
  PHONE_NOT_VERIFIED_EVENT: "ck:phone-not-verified",
  getSession: () => api.getSession(),
  sendPhoneCode: (p: string) => api.sendPhoneCode(p),
  confirmPhoneCode: (c: string) => api.confirmPhoneCode(c),
  confirmPhoneProof: (r: string, c: string) => api.confirmPhoneProof(r, c),
  updateProfile: (...a: unknown[]) => api.updateProfile(...a),
  getProfile: () => api.getProfile(),
}));
const auth = { user: { email: "asha@test.com", role: "DONOR" } as { email: string; role: string } | null, logout: vi.fn(), updateUser: vi.fn() };
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { PhoneVerificationGate } from "./PhoneVerificationGate";
import { usePhoneCode } from "./usePhoneCode";
import { useProfileSave } from "./useProfileSave";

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
    expect(screen.getByRole("dialog")).toHaveClass("z-[10000]"); // above the welcome popup, which is z-[9999]
    expect(screen.getByRole("dialog")).not.toHaveClass("z-[100]");
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /send code on whatsapp/i }));
    await waitFor(() => expect(api.sendPhoneCode).toHaveBeenCalledWith("+919822200001"));
    await screen.findByLabelText(/six digit verification code/i);
    typeCode("123456");
    await waitFor(() => expect(api.confirmPhoneCode).toHaveBeenCalledWith("123456"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 3000 });
  });

  it("opens when the server refuses a change for an unverified phone", async () => {
    api.getSession.mockResolvedValueOnce({ authenticated: true, phone: "+919822200001", phoneVerificationRequired: false })
      .mockResolvedValue({ authenticated: true, phone: "+919822200001", phoneVerificationRequired: true });
    render(<PhoneVerificationGate />);
    await act(async () => {});
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => { window.dispatchEvent(new Event("ck:phone-not-verified")); });
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("lets a wrong saved number be corrected and verifies the new one", async () => {
    api.getSession.mockResolvedValue({ authenticated: true, phone: "12345", phoneVerificationRequired: true });
    api.sendPhoneCode.mockResolvedValue({ code: "SENT", message: "" });
    api.confirmPhoneCode.mockResolvedValue({ code: "VERIFIED", message: "" });
    render(<PhoneVerificationGate />);
    const input = await screen.findByLabelText("WhatsApp number");
    expect(screen.getByText(/if it is wrong or old, change it here/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /send code on whatsapp/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a 10-digit Indian mobile number.");
    expect(api.sendPhoneCode).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "9822200002" } });
    fireEvent.click(screen.getByRole("button", { name: /send code on whatsapp/i }));
    await waitFor(() => expect(api.sendPhoneCode).toHaveBeenCalledWith("+919822200002"));
    await screen.findByLabelText(/six digit verification code/i);
    typeCode("123456");
    await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ phone: "+919822200002" }), { timeout: 3000 });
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
    return <><button onClick={() => { void run((p, n) => (n ? call(p, n) : call(p))).then((r) => { result = r; }); }}>go</button>{phoneCodeDialog}</>;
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

  it("login: a wrong number is corrected, another one can be chosen, then the login goes on", async () => {
    call.mockResolvedValueOnce({ needsPhoneNumber: true, phone: "1234567890" })
      .mockRejectedValueOnce(new Error("We couldn't send the code on WhatsApp."))
      .mockResolvedValueOnce({ needsPhoneCode: true, requestId: "req-1", phoneHint: "******0002" })
      .mockResolvedValueOnce({ needsPhoneCode: true, requestId: "req-2", phoneHint: "******0003" })
      .mockResolvedValueOnce({ email: "a@test.com" });
    api.confirmPhoneProof.mockResolvedValue({ code: "VERIFIED", message: "" });
    const type = (n: string) => {
      fireEvent.change(screen.getByLabelText("WhatsApp number"), { target: { value: n } });
      fireEvent.click(screen.getByRole("button", { name: /send code on whatsapp/i }));
    };
    render(<Page />);
    fireEvent.click(screen.getByText("go"));
    expect(await screen.findByLabelText("WhatsApp number")).toHaveValue("1234567890");
    type("9822200002");
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't send the code on WhatsApp.");
    type("9822200002");
    await screen.findByText("******0002");
    fireEvent.click(screen.getByRole("button", { name: /change number/i }));
    expect(await screen.findByLabelText("WhatsApp number")).toHaveValue("9822200002");
    type("9822200003");
    await screen.findByText("******0003");
    expect(result).toBe("pending"); // not signed in yet
    typeCode("654321");
    await waitFor(() => expect(result).toEqual({ email: "a@test.com" }), { timeout: 3000 });
    expect(api.confirmPhoneProof).toHaveBeenCalledWith("req-2", "654321");
    expect(call).toHaveBeenLastCalledWith("req-2", "+919822200003");
  });

  it("login: going back from the number leaves them signed out", async () => {
    call.mockResolvedValue({ needsPhoneNumber: true, phone: "1234567890" });
    render(<Page />);
    fireEvent.click(screen.getByText("go"));
    fireEvent.click(await screen.findByRole("button", { name: /go back/i }));
    await waitFor(() => expect(result).toBeNull());
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("going back resolves to null without repeating the call", async () => {
    call.mockResolvedValue({ needsPhoneCode: true, requestId: "req-1", phoneHint: "******0001" });
    render(<Page />);
    fireEvent.click(screen.getByText("go"));
    fireEvent.click(await screen.findByRole("button", { name: /go back/i }));
    await waitFor(() => expect(result).toBeNull());
    expect(call).toHaveBeenCalledTimes(1);
  });

  const askedThenMerge = () => {
    call.mockResolvedValueOnce({ needsPhoneCode: true, requestId: "req-1", phoneHint: "******0001" })
      .mockResolvedValueOnce({ needsMergeConfirm: true, oldEmail: "xyz***on@test.com", newEmail: "abc@test.com" })
      .mockResolvedValueOnce({ email: "abc@test.com" });
    api.confirmPhoneProof.mockResolvedValue({ code: "VERIFIED", message: "" });
  };
  function MergePage() {
    const { run, phoneCodeDialog } = usePhoneCode();
    return <><button onClick={() => { void run((p, n, m) => call(p, n, m)).then((r) => { result = r; }); }}>go</button>{phoneCodeDialog}</>;
  }

  it("asks before the WhatsApp account is moved, then goes on", async () => {
    askedThenMerge();
    render(<MergePage />);
    fireEvent.click(screen.getByText("go"));
    await screen.findByText("******0001");
    typeCode("654321");
    expect(await screen.findByText("xyz***on@test.com", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText("abc@test.com")).toBeInTheDocument();
    expect(result).toBe("pending");
    fireEvent.click(screen.getByRole("button", { name: /continue and move my history/i }));
    await waitFor(() => expect(result).toEqual({ email: "abc@test.com" }));
    expect(call).toHaveBeenLastCalledWith("req-1", undefined, true);
  });

  it("moves nothing when they go back from that question", async () => {
    askedThenMerge();
    render(<MergePage />);
    fireEvent.click(screen.getByText("go"));
    await screen.findByText("******0001");
    typeCode("654321");
    fireEvent.click(await screen.findByRole("button", { name: /use the old email/i }, { timeout: 3000 }));
    await waitFor(() => expect(result).toBeNull());
    expect(call).toHaveBeenCalledTimes(2);
  });
});

describe("useProfileSave", () => {
  const seen = vi.fn();
  function Page() {
    const { save, phoneCodeDialog } = useProfileSave();
    return <><button onClick={() => { void save({ fullName: "Asha", phone: "+919822200002" }).then(seen); }}>save</button>{phoneCodeDialog}</>;
  }
  beforeEach(() => { seen.mockReset(); api.updateProfile.mockReset(); api.getProfile.mockReset(); });

  it("saves the new number after the code and keeps the ID warning of the first answer", async () => {
    api.updateProfile.mockResolvedValueOnce({ needsPhoneCode: true, requestId: "req-1", phoneHint: "******0002", documentWarning: "Check your ID" })
      .mockResolvedValueOnce({ phone: "+919822200002" });
    api.confirmPhoneProof.mockResolvedValue({ code: "VERIFIED", message: "" });
    render(<Page />);
    fireEvent.click(screen.getByText("save"));
    await screen.findByText("******0002");
    expect(seen).not.toHaveBeenCalled();
    typeCode("654321");
    await waitFor(() => expect(seen).toHaveBeenCalledWith({ profile: { phone: "+919822200002", documentWarning: "Check your ID" }, phoneChanged: true }), { timeout: 3000 });
    expect(api.updateProfile).toHaveBeenLastCalledWith({ fullName: "Asha", phone: "+919822200002" }, "req-1", undefined);
  });

  it("keeps the old number when they go back", async () => {
    api.updateProfile.mockResolvedValue({ needsPhoneCode: true, requestId: "req-1", phoneHint: "******0002" });
    api.getProfile.mockResolvedValue({ phone: "+919822200001" });
    render(<Page />);
    fireEvent.click(screen.getByText("save"));
    fireEvent.click(await screen.findByRole("button", { name: /go back/i }));
    await waitFor(() => expect(seen).toHaveBeenCalledWith({ profile: { phone: "+919822200001" }, phoneChanged: false }));
    expect(api.updateProfile).toHaveBeenCalledTimes(1);
  });
});
