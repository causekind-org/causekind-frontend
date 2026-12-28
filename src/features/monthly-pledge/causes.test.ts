import { describe, expect, it } from "vitest";
import { amountProblem, billingAddress, categoryCause, checkoutHref, parseAmount } from "./causes";

describe("helpers", () => {
  it("parses whole rupees only", () => {
    expect(parseAmount("3000")).toBe(3000);
    for (const bad of ["", "0", "12.5", "abc", null]) expect(parseAmount(bad)).toBeNull();
  });
  it("checks the backend's monthly limits", () => {
    expect(amountProblem(9)).toMatch(/₹10 /);
    for (const ok of [10, 50, 999]) expect(amountProblem(ok)).toBeNull();
    expect(amountProblem(100001)).toMatch(/1,00,000/);
    expect(amountProblem(1000)).toBeNull();
  });
  it("reads a category by title or slug", () => {
    expect(categoryCause("Animal Welfare")).toBe("animal-welfare");
    expect(categoryCause("Something else")).toBeNull();
  });
  it("builds links and addresses", () => {
    expect(checkoutHref("healthcare", 1000)).toBe("/monthly-pledge/healthcare?amount=1000");
    expect(checkoutHref("healthcare", null)).toBe("/monthly-pledge/healthcare");
    expect(billingAddress("  12 MG  Road, Pune ", "411001")).toBe("12 MG Road, Pune, PIN 411001");
    expect(billingAddress("x".repeat(400), "411001")).toHaveLength(300);
  });
});
