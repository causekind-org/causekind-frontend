import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";

const toastError = vi.fn();
vi.mock("sonner", () => ({ toast: { error: toastError } }));

describe("SahasDonateDialog, loaded on demand", () => {
  beforeEach(() => { vi.resetModules(); toastError.mockClear(); });
  afterEach(() => { cleanup(); vi.doUnmock("./SahasDonateDialog"); });

  it("shows the form, and at once on the second opening", async () => {
    vi.doMock("./SahasDonateDialog", () => ({ SahasDonateDialog: ({ slug }: { slug: string }) => <p>form for {slug}</p> }));
    const { SahasDonateDialog } = await import("./SahasDonateDialogLazy");
    const first = render(<SahasDonateDialog slug="a" onClose={() => {}} />);
    await screen.findByText("form for a");
    first.unmount();
    render(<SahasDonateDialog slug="b" onClose={() => {}} />);
    expect(screen.getByText("form for b")).toBeTruthy(); // no waiting
  });

  it("says so and closes when the form cannot be downloaded", async () => {
    vi.doMock("./SahasDonateDialog", () => { throw new Error("offline"); });
    const { SahasDonateDialog } = await import("./SahasDonateDialogLazy");
    const onClose = vi.fn();
    render(<SahasDonateDialog slug="a" onClose={onClose} />);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(toastError).toHaveBeenCalledTimes(1);
  });
});
