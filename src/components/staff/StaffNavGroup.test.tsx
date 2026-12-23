// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StaffNavGroup } from "./StaffShell";

afterEach(cleanup);

it("folds and unfolds a sidebar group from its heading", () => {
  render(<StaffNavGroup title="NGO operations"><span>NGO Drives</span></StaffNavGroup>);
  const heading = screen.getByRole("button", { name: "NGO operations" });
  expect(heading.getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(heading);
  expect(heading.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(heading);
  expect(heading.getAttribute("aria-expanded")).toBe("true");
});
