import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PublicItemRequest } from "@/lib/api";

vi.mock("@/hooks/useDynamicTranslation", () => ({
  useDynamicTranslation: (value: string | null) => value,
  TranslatedText: ({ text }: { text?: string }) => <>{text ?? ""}</>,
}));
vi.mock("@/components/CategoryName", () => ({ CategoryName: ({ id }: { id: string }) => <>{id}</> }));

import { HomeNeeds } from "./HomeNeeds";

function need(id: number, over: Partial<PublicItemRequest> = {}): PublicItemRequest {
  return {
    id, title: `Need ${id}`, category: "Education", quantity: 2, urgency: "NORMAL", city: "Virar, MH",
    description: null, createdAt: new Date().toISOString(), imageUrl: null, emergency: false, doneeFirstName: "Aarav",
    ...over,
  };
}

describe("HomeNeeds", () => {
  it("renders nothing while the board is empty", () => {
    const { container } = render(<HomeNeeds requests={[]} audience="guest" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("keeps up to four in a grid, with no scrolling row", () => {
    render(<HomeNeeds requests={Array.from({ length: 4 }, (_, i) => need(i + 1))} audience="donor" />);
    expect(screen.getAllByRole("article")).toHaveLength(4);
    expect(screen.queryByRole("region", { name: "Open needs" })).toBeNull();
  });

  it("puts more than four in a scrolling row with arrows, all of them shown", () => {
    render(<HomeNeeds requests={Array.from({ length: 8 }, (_, i) => need(i + 1))} audience="donor" />);
    expect(screen.getByRole("region", { name: "Open needs" })).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(8);
    // The arrows depend on real widths (jsdom has no layout); checked in the browser.
    expect(screen.getByRole("link", { name: /Browse all needs/ })).toHaveAttribute("href", "/requests");
  });

  it("stops the row at twelve and says honestly how many more wait on /requests", () => {
    render(<HomeNeeds requests={Array.from({ length: 15 }, (_, i) => need(i + 1))} audience="donor" />);
    expect(screen.getAllByRole("article")).toHaveLength(12);
    expect(screen.getByRole("link", { name: /See 3 more needs/ })).toHaveAttribute("href", "/requests");
  });

  it("shows the newest needs first, whatever order the board arrives in", () => {
    render(<HomeNeeds audience="donor" requests={[
      need(1, { title: "Old", createdAt: "2026-11-01T10:00:00" }),
      need(2, { title: "Newest", createdAt: "2026-12-10T10:00:00", }),
      need(3, { title: "Urgent but older", createdAt: "2026-11-20T10:00:00", emergency: true }),
    ]} />);
    expect(screen.getAllByRole("article").map((a) => a.querySelector("h3")?.textContent)).toEqual(["Newest", "Urgent but older", "Old"]);
  });

  it("sends donors to the offer form and guests to log in first", () => {
    const { unmount } = render(<HomeNeeds requests={[need(7)]} audience="donor" />);
    // Two copies of each need: the cards (tablet/desktop) and the phone tickets; CSS shows one.
    const donorLinks = screen.getAllByRole("link", { name: /Give this/ });
    expect(donorLinks).toHaveLength(2);
    donorLinks.forEach((a) => expect(a).toHaveAttribute("href", "/requests/7/offer"));
    unmount();
    render(<HomeNeeds requests={[need(7)]} audience="guest" />);
    screen.getAllByRole("link", { name: /Give this/ }).forEach((a) => expect(a.getAttribute("href")).toMatch(/login.*requests%2F7%2Foffer/));
  });

  it("gives phones a coverflow of every shown need, one ticket tall", () => {
    render(<HomeNeeds requests={Array.from({ length: 15 }, (_, i) => need(i + 1))} audience="donor" />);
    const flow = screen.getByRole("region", { name: /swipe the tickets/ });
    expect(flow.querySelectorAll("h3")).toHaveLength(12);
    expect(screen.getByRole("button", { name: "Previous need" })).toBeDisabled();
    expect(screen.getByRole("link", { name: /See all 15 needs/ })).toHaveAttribute("href", "/requests");
  });

  it("filters by category, with only the categories that have needs", async () => {
    const board = [need(1), need(2), need(3, { category: "Clothing", title: "Jacket" }), need(4)];
    render(<HomeNeeds requests={board} audience="donor" />);
    expect(screen.queryByRole("button", { name: /Furniture/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Clothing/ }));
    // Leaving cards stay mounted until their exit animation ends.
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(1));
    expect(screen.getByRole("article")).toHaveTextContent("Jacket");
  });
});
