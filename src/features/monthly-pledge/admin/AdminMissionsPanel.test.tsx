import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { MissionAdminDetail } from "@/lib/api";
import { AdminMissionsPanel } from "./AdminMissionsPanel";
import { draftFor, fileProblem, inputOf, formOf, slugify } from "./missionForm";

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), move: vi.fn(), postUpdate: vi.fn(), uploadMedia: vi.fn() }));
vi.mock("@/lib/api", async (original) => ({ ...(await original<typeof import("@/lib/api")>()), missionAdmin: api }));
vi.mock("../MissionPage", () => ({ MissionPreview: () => <div>preview</div> }));

const detail = (over: Partial<MissionAdminDetail> = {}): MissionAdminDetail => ({
  id: 1, version: 4, status: "LIVE", slug: "food-hunger", slugFixed: true, name: "Food for families", sortOrder: 1, imageUrl: null, imageAlt: null, photoConsent: false,
  content: { headline: "h", message: "m", whoFor: "w", whyMonthly: "y", amounts: [500], prices: [], facts: [], gallery: [], faqs: [] },
  raised: 1000, activePledges: 2, monthlyTotal: 1500, openPledges: 3, missing: [], updates: [], ...over,
});
const open = async (d: MissionAdminDetail) => {
  api.list.mockResolvedValue([{ id: 1, slug: d.slug, name: d.name, status: d.status, activePledges: 2, monthlyTotal: 1500, raised: 1000, updatedAt: "2026-12-24" }]);
  api.get.mockResolvedValue(d);
  render(<AdminMissionsPanel />);
  fireEvent.click(await screen.findByRole("button", { name: d.name }));
  await screen.findByRole("heading", { name: d.name });
};

describe("AdminMissionsPanel", () => {
  beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); });

  it("says how many pledges stop before it closes a mission", async () => {
    await open(detail());
    fireEvent.click(screen.getByRole("button", { name: "Close for good" }));
    screen.getByText(/3 pledges will stop, and each donor gets an email/);
    expect(api.move).not.toHaveBeenCalled();
    api.move.mockResolvedValue(detail({ status: "CLOSED", openPledges: 0 }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, close it" }));
    await waitFor(() => expect(api.move).toHaveBeenCalledWith(1, "close", 4));
  });

  it("goes live in one click with an almost empty form, saving what was typed first", async () => {
    const blank = { headline: null, message: null, whoFor: null, whyMonthly: null, amounts: [], prices: [], facts: [], gallery: [], faqs: [] };
    await open(detail({ status: "DRAFT", content: blank }));
    fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "Clean water" } });
    api.update.mockResolvedValue(detail({ status: "DRAFT", version: 5, content: blank }));
    api.move.mockResolvedValue(detail({ version: 6, content: blank }));
    fireEvent.click(screen.getByRole("button", { name: "Go live" }));
    await waitFor(() => expect(api.move).toHaveBeenCalledWith(1, "live", 5));
    expect(api.update).toHaveBeenCalledWith(1, expect.objectContaining({ version: 4, content: expect.objectContaining({ headline: "Clean water" }) }));
  });

  it("posts an update, and asks for permission only when there are photos", async () => {
    await open(detail());
    fireEvent.click(screen.getByRole("tab", { name: "Updates" }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "40 kits" } });
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "Handed out." } });
    expect(screen.queryByText(/Everyone shown agreed/)).toBeNull();
    api.uploadMedia.mockResolvedValue({ file: "f", url: "https://x/a.webp", video: false, alt: null });
    fireEvent.change(screen.getByLabelText("Add photos or a video"), { target: { files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] } });
    fireEvent.click(await screen.findByLabelText(/Everyone shown agreed/));
    api.postUpdate.mockResolvedValue({ id: 9, version: 0, title: "40 kits", note: "Handed out.", delivered: false, media: [], publishedAt: "2026-12-24", correctedAt: null });
    fireEvent.click(screen.getByRole("button", { name: "Post update" }));
    await waitFor(() => expect(api.postUpdate).toHaveBeenCalledWith(1, expect.objectContaining({ title: "40 kits", consent: true })));
    await screen.findByRole("tab", { name: "Updates (1)" });
  });

  it("says why a slow list is slow, and opens it when the first request answers after Try again", async () => {
    vi.useFakeTimers();
    try {
      let answer!: (rows: never[]) => void;
      let fail!: (e: Error) => void;
      api.list.mockReturnValueOnce(new Promise((r) => { answer = r; })).mockReturnValueOnce(new Promise((_, r) => { fail = r; }));
      render(<AdminMissionsPanel />);
      const add = screen.getByRole<HTMLButtonElement>("button", { name: "New mission" });
      expect(add.disabled).toBe(true);
      screen.getByText("Loading…");
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      act(() => { vi.advanceTimersByTime(5000); });
      screen.getByText(/taking longer than usual/);
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      screen.getByText("Loading…");
      expect(api.list).toHaveBeenCalledTimes(2);
      await act(async () => { answer([]); });
      screen.getByText(/No missions yet/);
      expect(add.disabled).toBe(false);
      await act(async () => { fail(new Error("late")); });
      screen.getByText(/No missions yet/);
    } finally { vi.useRealTimers(); }
  });

  it("offers Try again after a failed list, and clears the error when it loads", async () => {
    api.list.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([]);
    render(<AdminMissionsPanel />);
    await screen.findByRole("alert");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "New mission" }).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText(/No missions yet/);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("mission form", () => {
  it("fills a known cause's draft and leaves a new cause to the admin", () => {
    expect(draftFor("food-hunger")?.content?.headline).toBeTruthy();
    expect(draftFor("clean-water")).toBeNull();
    expect(slugify("  Clean Water! ")).toBe("clean-water");
  });
  it("sends numbers, and drops rows left empty", () => {
    const f = { ...formOf(detail()), amounts: ["500", "", "1,000"], prices: [{ amount: "800", text: "one kit" }, { amount: "", text: "" }] };
    const c = inputOf(f, 4).content!;
    expect(c.amounts).toEqual([500, 1000]);
    expect(c.prices).toEqual([{ amount: 800, text: "one kit" }]);
  });
  it("takes photos and one small MP4, nothing else", () => {
    const limits = { photos: 6, videos: 1 };
    expect(fileProblem({ type: "video/mp4", size: 1000 }, [], limits)).toBeNull();
    expect(fileProblem({ type: "video/quicktime", size: 1000 }, [], limits)).toMatch(/MP4/);
    expect(fileProblem({ type: "video/mp4", size: 11 * 1024 * 1024 }, [], limits)).toMatch(/10 MB/);
    expect(fileProblem({ type: "video/mp4", size: 1000 }, [{ video: true }], limits)).toMatch(/1 video/);
    expect(fileProblem({ type: "image/png", size: 1000 }, Array(6).fill({ video: false }), limits)).toMatch(/6 photos/);
  });
});
