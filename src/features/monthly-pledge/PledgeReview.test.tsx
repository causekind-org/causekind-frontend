import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { Mission } from "./missionData";
import { PledgeReview } from "./PledgeReview";

vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (key: string) => key }));
vi.mock("@/components/LandingTranslation", () => ({ LandingText: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/components/AppLink", () => ({ default: (props: React.ComponentProps<"a">) => <a {...props} /> }));

const review = (whatsappUpdates: boolean | null, setWhatsappUpdates = vi.fn()) => render(
  <PledgeReview mission={{ slug: "meals", title: "Meals", image: null } as unknown as Mission} amount={500} tip={0} total={500} monthlyDay="28th" wants80g={false}
    email="asha@example.com" consent={false} setConsent={vi.fn()} consentError={null} busy={false} payError={null}
    whatsappUpdates={whatsappUpdates} setWhatsappUpdates={setWhatsappUpdates} onBack={vi.fn()} onSubmit={vi.fn()} />);

describe("WhatsApp updates box on the last pledge step", () => {
  it("is there for a guest and can be unticked", () => {
    const set = vi.fn();
    review(true, set);
    const box = screen.getByRole("checkbox", { name: /updates[ _]on/i }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(set).toHaveBeenCalledWith(false);
  });

  it("is not shown to a signed-in donor", () => {
    review(null);
    expect(screen.getAllByRole("checkbox")).toHaveLength(1); // only the autopay consent
  });
});
