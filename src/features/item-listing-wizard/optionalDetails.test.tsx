import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { OptionalDetails } from "./steps/OptionalDetails";
import { emptyModel, type WizardModel } from "./wizardModel";
import { stepForField } from "./wizardSchema";

const show = (over: Partial<WizardModel>, errors: Record<string, string> = {}) => render(
  <OptionalDetails model={{ ...emptyModel, ...over }} errors={errors} aiFilled={new Set()} uncertain={new Set()} onChange={vi.fn()} />,
);

describe("the optional item details", () => {
  it("are folded until the donor opens them", () => {
    show({ category: "Electronics" });
    expect(screen.queryByLabelText("Brand")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Add more details/ }));
    expect(screen.getByLabelText("Brand")).toBeInTheDocument();
  });

  it("are open when one is filled in or has an error", () => {
    const { unmount } = show({ category: "Electronics", brand: "Dell" });
    expect(screen.getByLabelText("Brand")).toHaveValue("Dell");
    unmount();
    show({ category: "Furniture" }, { dimensions: "Keep dimensions under 120 characters" });
    expect(screen.getByLabelText("Size")).toBeInTheDocument();
  });

  it("never fold the size of clothes, and are absent for books", () => {
    const { unmount } = show({ category: "Clothing" });
    expect(screen.getByLabelText("Size")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    unmount();
    expect(show({ category: "Education", subcategory: "Books" }).container).toBeEmptyDOMElement();
  });

  it("belong to the item details step, with the condition", () => {
    for (const f of ["title", "condition", "description", "brand", "dimensions"]) expect(stepForField(f)).toBe("basics");
  });
});
