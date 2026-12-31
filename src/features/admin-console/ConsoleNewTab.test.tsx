// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConsoleSectionsNav } from "./consoleSections";

afterEach(cleanup);

it("only WhatsApp and CRM get an icon that opens them in a new tab", () => {
  const onOpen = vi.fn();
  render(<ConsoleSectionsNav section="whatsapp" canSee={() => true} onOpen={onOpen} />);
  const links = screen.getAllByRole("link");
  expect(links.map((l) => [l.getAttribute("aria-label"), l.getAttribute("href"), l.getAttribute("target")])).toEqual([
    ["Open WhatsApp in a new tab", "/whatsapp-admin", "_blank"],
    ["Open CRM in a new tab", "/crm", "_blank"],
  ]);
  fireEvent.click(links[0]);
  expect(onOpen).not.toHaveBeenCalled();
  // The name itself still opens the section inside the console.
  const item = screen.getByRole("button", { name: "WhatsApp" });
  expect(item.getAttribute("aria-current")).toBe("page");
  fireEvent.click(item);
  expect(onOpen).toHaveBeenCalledWith("whatsapp");
});

it("no icon for someone who may not open them", () => {
  render(<ConsoleSectionsNav section={null} canSee={(k) => k === "mail-center"} onOpen={() => {}} />);
  expect(screen.queryAllByRole("link")).toHaveLength(0);
});
