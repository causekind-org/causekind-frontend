import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { crmWhatsAppRequests, crmWhatsAppSummary } from "@/lib/api";
import { CrmConsoleSection } from "./CrmConsole";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { warning: vi.fn(), success: vi.fn(), error: vi.fn() }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { role: "ADMIN" } }) }));
vi.mock("./CrmLeadsPanel", () => ({ CrmLeadsPanel: () => "OVERVIEW" }));
vi.mock("./CrmContactsPanel", () => ({ CrmContactsPanel: () => "ALL CONTACTS" }));
vi.mock("./CrmWorkSummary", () => ({ CrmWorkSummary: () => "FOLLOW UPS" }));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  adminGetMyPermissions: vi.fn(async () => ({})),
  crmWhatsAppSummary: vi.fn(),
  crmWhatsAppRequests: vi.fn(),
}));

const asha = {
  id: 1, phone: "+919876543210", name: "Asha", email: null, city: "Pune", lastMessage: "Please call me", status: "OPEN" as const,
  createdAt: "2026-12-28T10:00:00Z", closedAt: null, closedBy: null, calls: [], askedAgainAt: null as string | null,
};
const list = (...content: (typeof asha)[]) => ({ content, page: 0, totalPages: 1, totalElements: content.length });
const next = async (open: number, latestAt: number) => {
  vi.mocked(crmWhatsAppSummary).mockResolvedValue({ open, latestAt });
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
};
const alerts = () => vi.mocked(toast.warning).mock.calls.length;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/admin/dashboard?section=crm");
  vi.mocked(crmWhatsAppRequests).mockResolvedValue(list(asha));
});
afterEach(() => { vi.useRealTimers(); });

it("alerts the CRM for a new request and when they ask again, and Open shows who to call", async () => {
  vi.mocked(crmWhatsAppSummary).mockResolvedValue({ open: 0, latestAt: 0 });
  render(<CrmConsoleSection />);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(alerts()).toBe(0);
  expect(screen.queryByLabelText(/waiting for a call/)).toBeNull();

  await next(1, 1000);
  expect(alerts()).toBe(1);
  expect(screen.getByLabelText("1 waiting for a call")).toBeInTheDocument();
  await next(1, 1000); // nothing new
  expect(alerts()).toBe(1);

  const { action } = vi.mocked(toast.warning).mock.calls[0][1] as unknown as { action: { onClick: () => void } };
  await act(async () => { action.onClick(); await vi.advanceTimersByTimeAsync(0); });
  expect(screen.getByText("Please call me")).toBeInTheDocument();

  // The telecaller is writing the call down when the same person asks again: alert, tag, and the text stays.
  fireEvent.click(screen.getByRole("button", { name: "Log call / history" }));
  fireEvent.change(screen.getByLabelText("What was the query"), { target: { value: "Payment problem" } });
  vi.mocked(crmWhatsAppRequests).mockResolvedValue(list({ ...asha, askedAgainAt: "2026-12-28T10:05:00Z" }));
  await next(1, 2000);
  expect(alerts()).toBe(2);
  expect(screen.getByText(/Asked again/)).toBeInTheDocument();
  expect(screen.getByLabelText("What was the query")).toHaveValue("Payment problem");

  await next(0, 0); // done
  expect(screen.queryByLabelText(/waiting for a call/)).toBeNull();
  expect(alerts()).toBe(2);
});

it("does not alert for people who were already waiting when the CRM was opened", async () => {
  vi.mocked(crmWhatsAppSummary).mockResolvedValue({ open: 3, latestAt: 9000 });
  render(<CrmConsoleSection />);
  await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
  expect(screen.getByLabelText("3 waiting for a call")).toBeInTheDocument();
  await next(2, 8000); // the newest one was closed
  expect(alerts()).toBe(0);
});
