import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ProfilePage from "@/app/[locale]/profile/page";
import { useAuth } from "@/hooks/useAuth";
import { getProfile, updateProfile } from "@/lib/api";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => "/profile", redirect: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getProfile: vi.fn(), updateProfile: vi.fn(),
  getMyItemRequests: vi.fn().mockResolvedValue([]), getMyItemListings: vi.fn().mockResolvedValue([]),
  getMyMatches: vi.fn().mockResolvedValue([]), getMyDonations: vi.fn().mockResolvedValue([]), getMyCampaigns: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/components/NewRequestLink", () => ({ NewRequestLink: () => null }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: vi.fn() }));
const locations = {
  countries: [{ value: "IN", label: "India" }, { value: "US", label: "United States" }],
  states: [{ value: "MH", label: "Maharashtra" }], cities: [{ value: "Virar", label: "Virar" }],
  dialCodes: [{ value: "IN", label: "India (+91)", phonecode: "91" }, { value: "US", label: "United States (+1)", phonecode: "1" }],
  dialCodesLoading: false,
};
vi.mock("@/hooks/useLocations", () => ({ useLocations: () => locations }));

const user = { id: 86, email: "donor@test.com", role: "DONOR", fullName: "Prachi" };
const auth = { user, isLoading: false, isRestoring: false, setUser: vi.fn(), updateUser: vi.fn(), logout: vi.fn(), setAuth: vi.fn() };

async function openWith(city: string | null) {
  vi.mocked(getProfile).mockResolvedValue({ ...user, phone: "9876546390", city, latitude: null, longitude: null } as never);
  vi.mocked(updateProfile).mockImplementation(async (d) => ({ ...user, ...d }) as never);
  const { container } = render(<ProfilePage />);
  const open = await waitFor(() => {
    const b = container.querySelector<HTMLButtonElement>('[data-tour="account-settings"]');
    if (!b || b.disabled) throw new Error("not ready");
    return b;
  }, { timeout: 10000 });
  fireEvent.click(open);
  return screen.findByRole("dialog");
}

const row = (dialog: HTMLElement, name: RegExp) =>
  Array.from(dialog.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")).find((b) => name.test(b.textContent ?? ""))!;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.mocked(useAuth).mockReturnValue(auth as never);
});

describe("profile: the saved city", { timeout: 20000 }, () => {
  it("is left alone when only the name changes, in an English (US) browser", async () => {
    expect(navigator.language).toBe("en-US");
    const dialog = await openWith("Virar");
    expect(dialog).toHaveTextContent("Virar");
    fireEvent.click(row(dialog, /full ?name|name/i));
    fireEvent.change(dialog.querySelector("#fullName")!, { target: { value: "Prachi Madane" } });
    fireEvent.submit(dialog.querySelector("form")!);
    await waitFor(() => expect(updateProfile).toHaveBeenCalled());
    expect(vi.mocked(updateProfile).mock.calls[0][0]).toEqual({ fullName: "Prachi Madane", phone: "+919876546390", city: undefined });
  });

  it("is saved with its country when the person edits it", async () => {
    const dialog = await openWith("Virar");
    fireEvent.click(row(dialog, /Virar/));
    fireEvent.change(dialog.querySelector("#city")!, { target: { value: "Vasai" } });
    fireEvent.submit(dialog.querySelector("form")!);
    await waitFor(() => expect(updateProfile).toHaveBeenCalled());
    expect(vi.mocked(updateProfile).mock.calls[0][0].city).toBe("Vasai, IN");
  });

  it("is never replaced by a country alone", async () => {
    const dialog = await openWith("Virar");
    fireEvent.click(row(dialog, /Virar/));
    fireEvent.change(dialog.querySelector("#city")!, { target: { value: " " } });
    fireEvent.submit(dialog.querySelector("form")!);
    await new Promise((r) => setTimeout(r, 50));
    expect(updateProfile).not.toHaveBeenCalled();
  });
});
