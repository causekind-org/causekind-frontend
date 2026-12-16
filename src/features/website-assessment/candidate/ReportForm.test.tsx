import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ReportForm } from "./ReportForm";
import type { Options, Session } from "../types";

vi.mock("../api", async (orig) => {
  const real = await orig<typeof import("../api")>();
  return { ...real, candidateApi: { ...real.candidateApi, file: vi.fn() } };
});

const opt = (value: string, label: string, description: string | null = null) => ({ value, label, description });
const options = (mode: "QA" | "UIUX"): Options => ({
  configured: true, emailEnabled: false, termsVersion: "2026-12-16",
  modes: [], states: [],
  categories: [{ ...opt(mode === "QA" ? "FUNCTIONAL" : "UX_USABILITY", "Functional", "Something does not work."), mode, nature: "LOGIC" }],
  natures: [], areas: [],
  severities: [opt("HIGH", "High", "A main feature is broken.")],
  priorities: [opt("P3", "P3 — Normal")],
  verdicts: [], fixStatuses: [], heuristics: [opt("CONSISTENCY", "Consistency and standards")],
  devices: [opt("DESKTOP", "Desktop"), opt("MOBILE", "Mobile")], staff: [],
  limits: { defaultDays: 7, maxDays: 90, defaultReports: 50, maxReports: 200, defaultSignupDays: 30, maxSignupDays: 365,
    screenshotMaxBytes: 5 * 1024 * 1024, screenshotTypes: ["image/png", "image/jpeg", "image/webp"], bulkPromptMax: 25 },
  permissions: { prompts: false },
});
const session = (mode: "QA" | "UIUX"): Session => ({
  mode, title: "QA Bug Hunt", targetUrl: "https://example.test/", instructions: "Test it.", candidateName: "Test Candidate",
  state: "IN_PROGRESS", expiresAt: "2026-12-23T00:00:00Z", startedAt: null, submittedAt: null, maxReports: 50, reportCount: 0,
  termsAccepted: true, termsVersion: "2026-12-16", acceptsReports: true, canSubmit: false, reports: [],
});

describe("ReportForm", () => {
  it("refuses to send without the required fields and a screenshot", async () => {
    const { candidateApi } = await import("../api");
    render(<ReportForm token="t" session={session("QA")} options={options("QA")} onFiled={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Send report" }));
    expect(await screen.findByText("A screenshot is required.")).toBeInTheDocument();
    expect(screen.getByText(/at least 5 characters/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/Please complete/);
    expect(candidateApi.file).not.toHaveBeenCalled();
    // The page address starts as the site under test.
    expect(screen.getByLabelText(/Page address/)).toHaveValue("https://example.test/");
  });

  it("rejects a file that isn't an image", () => {
    render(<ReportForm token="t" session={session("QA")} options={options("QA")} onFiled={vi.fn()} onCancel={vi.fn()} />);
    const input = document.getElementById("wa-shot") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "notes.txt", { type: "text/plain" })] } });
    expect(screen.getByText("Upload a PNG, JPG or WEBP image.")).toBeInTheDocument();
  });

  it("asks UI/UX reviewers for the user's problem and a suggested improvement", () => {
    render(<ReportForm token="t" session={session("UIUX")} options={options("UIUX")} onFiled={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText(/Problem for the user/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Suggested improvement/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Usability principle/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Steps to reproduce/)).not.toBeInTheDocument();
  });
});
