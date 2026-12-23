import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ItemListing } from "@/lib/api";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  getInventoryCentre: vi.fn(async () => ({ address: "CauseKind, Eva Apartment CHS, Vasai West", mapUrl: "https://maps.app.goo.gl/x" })),
}));

import { HandoverQuestion } from "./HandoverQuestion";
import { emptyModel, modelFromListing, type WizardModel } from "./wizardModel";
import { serialize } from "./wizardSerializer";
import { validateAll, validateStep } from "./wizardSchema";

const photo = (id: string) => ({ id, localUrl: null, remoteUrl: "https://example.invalid/p.jpg", status: "uploaded", file: null, error: null, moderationStatus: "APPROVED" });
/** Everything filled in except the pickup place and how it is given. */
const filled = {
  ...emptyModel, photos: [photo("a"), photo("b")], category: "Furniture", subcategory: "", title: "Study table",
  approximateAge: "1–3 years", condition: "Good", noDefects: true,
  description: "A strong wooden study table with two drawers.", declarationsConfirmed: true,
} as unknown as WizardModel;

describe("how the item is donated", () => {
  it("has to be chosen", () => {
    expect(validateStep("location", filled).handoverRoute).toBeTruthy();
    expect(validateStep("location", { ...filled, handoverRoute: "DIRECT" }).handoverRoute).toBeUndefined();
  });

  it("needs a method, and no pickup place, for the CauseKind centre", () => {
    const inventory: WizardModel = { ...filled, handoverRoute: "INVENTORY" };
    expect(validateStep("location", inventory).inboundMethod).toBeTruthy();
    expect(validateStep("location", { ...inventory, inboundMethod: "DROP_OFF" })).toEqual({});
    expect(Object.keys(validateAll({ ...inventory, inboundMethod: "COURIER" }))).toEqual(["subcategory"]);
  });

  it("still needs the pickup place when given directly", () => {
    expect(Object.keys(validateStep("location", { ...filled, handoverRoute: "DIRECT" }))).toEqual(
      expect.arrayContaining(["stateIso", "city", "pincode"]));
  });

  it("is saved only once chosen", () => {
    expect(serialize(filled)).not.toHaveProperty("handoverRoute");
    expect(serialize({ ...filled, handoverRoute: "DIRECT", inboundMethod: "COURIER" })).not.toHaveProperty("inboundMethod");
    expect(serialize({ ...filled, handoverRoute: "INVENTORY", inboundMethod: "COURIER" }))
      .toMatchObject({ handoverRoute: "INVENTORY", inboundMethod: "COURIER" });
  });

  it("treats an older submitted listing as given directly, and asks for a draft", () => {
    const old = { status: "NEEDS_INFORMATION", city: "", handoverRoute: null } as unknown as ItemListing;
    expect(modelFromListing(old).handoverRoute).toBe("DIRECT");
    expect(modelFromListing({ ...old, status: "DRAFT" }).handoverRoute).toBe("");
  });

  it("shows the centre address and map before the choice, and not for Give directly", async () => {
    const props = { method: "" as const, errors: {}, onRoute: vi.fn(), onMethod: vi.fn() };
    const { rerender } = render(<HandoverQuestion route="" {...props} />);
    expect(await screen.findByText(/Eva Apartment CHS/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Google Maps/ })).toHaveAttribute("href", "https://maps.app.goo.gl/x");
    rerender(<HandoverQuestion route="DIRECT" {...props} />);
    expect(screen.queryByText(/Eva Apartment CHS/)).not.toBeInTheDocument();
  });

  it("reports the choice", () => {
    const onRoute = vi.fn(); const onMethod = vi.fn();
    render(<HandoverQuestion route="INVENTORY" method="" errors={{ inboundMethod: "Choose one" }} onRoute={onRoute} onMethod={onMethod} />);
    fireEvent.click(screen.getByRole("radio", { name: /Give directly/ }));
    fireEvent.click(screen.getByRole("radio", { name: /courier it/ }));
    expect(onRoute).toHaveBeenCalledWith("DIRECT");
    expect(onMethod).toHaveBeenCalledWith("COURIER");
    expect(screen.getByRole("alert")).toHaveTextContent("Choose one");
  });
});
