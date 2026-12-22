import { describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { StoredImageFallback } from "@/components/media/StoredImageFallback";
import { CampaignPhoto } from "./CampaignPhoto";

const broken = "http://localhost:8080/local-uploads/sahas-campaigns/56/a.webp";

describe("CampaignPhoto", () => {
  it("shows the cause photo, not the grey placeholder, when the campaign photo fails", () => {
    const { container } = render(<><StoredImageFallback /><CampaignPhoto src={broken} alt="Campaign" fallback="/cause.webp" /></>);
    const img = () => container.querySelector("img")!;
    expect(img().getAttribute("src")).toBe(broken);
    expect(img().alt).toBe("Campaign");
    fireEvent.error(img());
    expect(img().getAttribute("src")).toBe("/cause.webp");
    expect(img().alt).toBe("");
  });
  it("shows the empty state and reports it when there is no fallback", () => {
    const onDead = vi.fn();
    const { container, getByText } = render(<CampaignPhoto src={broken} empty={<i>none</i>} onDead={onDead} />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    getByText("none");
    expect(onDead).toHaveBeenCalledOnce();
  });
  it("tries a new photo after an earlier one failed", () => {
    const { container, rerender } = render(<CampaignPhoto src={broken} fallback="/cause.webp" />);
    fireEvent.error(container.querySelector("img")!);
    rerender(<CampaignPhoto src="/good.webp" fallback="/cause.webp" />);
    expect(container.querySelector("img")!.getAttribute("src")).toBe("/good.webp");
  });
});
