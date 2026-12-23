import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ sahas: vi.fn(), funds: vi.fn() }));
vi.mock("@/lib/features", () => ({ FEATURES: { sahas: true, fundraising: true } }));
vi.mock("@/lib/api", () => ({
  sahasCampaigns: { live: api.sahas },
  fundraisers: { live: api.funds },
}));
vi.mock("@/features/sahas/sahasUi", () => ({
  tabOf: (phase: string) => (phase === "UPCOMING" ? "upcoming" : phase === "CLOSED" ? "completed" : "active"),
  SahasCard: ({ c }: { c: { title: string } }) => <article>{c.title}</article>,
}));
vi.mock("@/components/AppLink", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

import { BlogLiveCauses } from "./BlogLiveCauses";

const sahas = (slug: string, phase: string) => ({ slug, title: `Campaign ${slug}`, phase });

describe("BlogLiveCauses", () => {
  beforeEach(() => { api.sahas.mockReset(); api.funds.mockReset(); });

  it("shows only active Sahas campaigns and links to /sahas", async () => {
    api.sahas.mockResolvedValue([sahas("a", "OPEN"), sahas("b", "CLOSED"), sahas("c", "UPCOMING"), sahas("d", "OPEN")]);
    render(<BlogLiveCauses kind="sahas" locale="en" />);
    expect(await screen.findByText("Campaign a")).toBeTruthy();
    expect(screen.getByText("Campaign d")).toBeTruthy();
    expect(screen.queryByText("Campaign b")).toBeNull();
    expect(screen.queryByText("Campaign c")).toBeNull();
    expect(screen.getByRole("link", { name: /See all CauseKind campaigns/ }).getAttribute("href")).toBe("/sahas");
  });

  it("shows nothing when no campaign is live or the request fails", async () => {
    api.sahas.mockResolvedValue([sahas("b", "CLOSED")]);
    const { container, unmount } = render(<BlogLiveCauses kind="sahas" locale="en" />);
    await waitFor(() => expect(api.sahas).toHaveBeenCalled());
    expect(container.innerHTML).toBe("");
    unmount();
    api.sahas.mockRejectedValue(new Error("down"));
    const second = render(<BlogLiveCauses kind="sahas" locale="en" />);
    await waitFor(() => expect(api.sahas).toHaveBeenCalledTimes(2));
    expect(second.container.innerHTML).toBe("");
  });

  it("shows live fundraisers linked to their pages", async () => {
    api.funds.mockResolvedValue([{ id: 7, title: "Surgery for Ravi", coverUrl: null, coverAltText: null, location: "Pune", raised: 5000, target: 20000 }]);
    render(<BlogLiveCauses kind="fundraisers" locale="en" />);
    const card = await screen.findByText("Surgery for Ravi");
    expect(card.closest("a")?.getAttribute("href")).toBe("/fundraisers/7");
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("25");
    expect(screen.getByRole("link", { name: /See all fundraisers/ }).getAttribute("href")).toBe("/fundraisers");
  });
});
