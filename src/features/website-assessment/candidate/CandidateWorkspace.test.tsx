import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CandidateWorkspace } from "./CandidateWorkspace";
import { candidateApi } from "../api";
import type { Session } from "../types";

vi.mock("../api", async (orig) => {
  const real = await orig<typeof import("../api")>();
  return { ...real, candidateApi: { ...real.candidateApi, session: vi.fn(), options: vi.fn(() => new Promise(() => {})) } };
});

const base: Session = {
  mode: "QA", title: "QA Bug Hunt", targetUrl: "https://www.causekind.com/", instructions: "", candidateName: "Test Candidate",
  state: "INVITED", expiresAt: "2026-12-23T09:00:00Z", startedAt: null, submittedAt: null, maxReports: 5, reportCount: 0,
  termsAccepted: false, termsVersion: "2026-12-16", acceptsReports: false, canSubmit: false, reports: [],
};

const open = async (s: Partial<Session>) => {
  vi.mocked(candidateApi.session).mockResolvedValue({ ...base, ...s });
  window.location.hash = "#test-token-for-the-workspace";
  render(<CandidateWorkspace />);
};

afterEach(() => { cleanup(); sessionStorage.clear(); });

describe("CandidateWorkspace states", () => {
  it("lets a new invitee start: the server's acceptsReports is false until the terms are accepted", async () => {
    await open({ state: "INVITED", acceptsReports: false });
    expect(await screen.findByRole("heading", { name: "Participation terms" })).toBeTruthy();
    expect(screen.queryByText(/no longer accepting reports/)).toBeNull();
    expect(window.location.hash).toBe("");
  });

  it("shows a withdrawn link only as a notice, without the brief", async () => {
    await open({ state: "CANCELLED", termsAccepted: true });
    expect(await screen.findByText("This assessment was withdrawn")).toBeTruthy();
    expect(screen.queryByText("QA Bug Hunt")).toBeNull();
  });

  it("explains an assessment that expired before it was started", async () => {
    await open({ state: "EXPIRED" });
    expect(await screen.findByText("This assessment has expired")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Participation terms" })).toBeNull();
  });
});
