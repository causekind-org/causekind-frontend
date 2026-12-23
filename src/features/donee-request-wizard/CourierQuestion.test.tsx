import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CourierQuestion } from "./CourierQuestion";

const yes = () => screen.getByRole("radio", { name: /Yes, I'll pay/ });
const no = () => screen.getByRole("radio", { name: /No, I can't pay/ });
const warning = () => screen.queryByText(/Your request will stay open/);

describe("CourierQuestion", () => {
  it("starts with nothing chosen and reports the choice", () => {
    const onChange = vi.fn();
    render(<CourierQuestion value={null} onChange={onChange} />);
    expect((yes() as HTMLInputElement).checked).toBe(false);
    expect((no() as HTMLInputElement).checked).toBe(false);
    expect(warning()).toBeNull();
    fireEvent.click(yes());
    expect(onChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(no());
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("says before choosing that No means fewer matches, and explains more after it", () => {
    const { rerender } = render(<CourierQuestion value={true} onChange={() => {}} />);
    expect(no().closest("label")?.textContent).toMatch(/chances of getting a match are lower/);
    expect(warning()).toBeNull();
    rerender(<CourierQuestion value={false} onChange={() => {}} />);
    expect(warning()).not.toBeNull();
  });

  it("announces the missing answer", () => {
    render(<CourierQuestion value={null} onChange={() => {}} error="Choose Yes or No" />);
    expect(screen.getByRole("alert").textContent).toBe("Choose Yes or No");
  });
});
