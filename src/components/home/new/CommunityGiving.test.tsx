import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { topDonors } = vi.hoisted(() => ({ topDonors: vi.fn() }));
vi.mock("@/lib/api", () => ({ fundraisers: { topDonors } }));
vi.mock("@/components/LandingTranslation", () => ({ LandingText: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("framer-motion", async (original) => ({ ...(await original<typeof import("framer-motion")>()), useInView: () => false }));

import { CommunityGiving } from "./CommunityGiving";

const EMPTY = "No donations yet. Be the first to give.";
const FAILED = "We could not load the donors. Please try again.";
const openCard = () => fireEvent.click(screen.getByRole("button", { name: "Our top givers" }));

describe("Top donors card", () => {
  beforeEach(() => { topDonors.mockReset(); render(<CommunityGiving>Our top givers</CommunityGiving>); });

  it("says there are no donations only when the list is really empty", async () => {
    topDonors.mockResolvedValue([]);
    openCard();
    expect(await screen.findByText(EMPTY)).toBeTruthy();
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  it("says the list did not load when it failed, and the next click tries again", async () => {
    topDonors.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([{ name: "Asha R.", total: 600, donations: 2 }]);
    openCard();
    expect(await screen.findByText(FAILED)).toBeTruthy();
    expect(screen.queryByText(EMPTY)).toBeNull();
    openCard();
    expect(await screen.findByText("Asha R.")).toBeTruthy();
    expect(screen.getByText("₹600")).toBeTruthy();
    expect(screen.queryByText(FAILED)).toBeNull();
  });
});
