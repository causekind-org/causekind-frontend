import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ detail: vi.fn() }));
const flags = vi.hoisted(() => ({ sahas: true }));

vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/lib/features", () => ({ FEATURES: flags }));
vi.mock("@/lib/api", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
  },
  sahasCampaigns: { detail: api.detail },
}));
vi.mock("./SahasCampaignClient", () => ({ default: ({ firstView }: { firstView?: unknown }) => firstView ?? null }));
vi.mock("@/components/AppLink", () => ({ default: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children) }));
vi.mock("@/components/skeletons", () => ({ PageSkeleton: () => "loading" }));
vi.mock("@/components/UiText", () => ({ UiText: ({ children }: { children: ReactNode }) => children }));

import { ApiError } from "@/lib/api";
import SahasCampaignPage, { generateMetadata } from "./page";

const card = (over: Record<string, unknown> = {}) => ({
  card: {
    slug: "feed-stray-animals", title: "Feed Stray Animals", summary: null, city: "Vasai", state: "Maharashtra",
    imageUrl: null, collectsItems: true, collectsMoney: true, phase: "OPEN", ...over,
  },
});
const meta = (slug = "feed-stray-animals") => generateMetadata({ params: Promise.resolve({ slug, locale: "en" }) });

describe("/sahas/[slug] metadata", () => {
  beforeEach(() => { api.detail.mockReset(); flags.sahas = true; });

  it("gives each campaign its own title, description and a clean canonical (no utm parameters)", async () => {
    api.detail.mockResolvedValue(card());
    const m = await meta();
    expect(m.title).toBe("Feed Stray Animals");
    expect(m.description).toBe("Feed Stray Animals: a campaign by Sahas Charitable Trust in Vasai, Maharashtra. Give items or donate money on CauseKind.");
    expect(m.alternates?.canonical).toBe("/sahas/feed-stray-animals");
    expect(m.robots).toBeUndefined();
  });

  it("uses the campaign summary as the description, capped at 160 characters", async () => {
    api.detail.mockResolvedValue(card({ summary: "x".repeat(300) }));
    expect(((await meta()).description ?? "").length).toBe(160);
  });

  it("never ends the description in the middle of a word, and tidies the title", async () => {
    const summary = "Your gift puts a warm blanket around someone sleeping on a pavement or in a tarpaulin hut this winter. A campaign by Sahas Charitable Trust in Vasai, Maharashtra, India.";
    api.detail.mockResolvedValue(card({ title: "Blankets for  people ", summary }));
    const m = await meta();
    expect(m.title).toBe("Blankets for people");
    expect((m.description ?? "").length).toBeLessThanOrEqual(160);
    expect(summary.split(/[ ,.]+/)).toContain((m.description ?? "").split(" ").pop());
  });

  it("keeps a paused campaign out of search but still names its canonical", async () => {
    api.detail.mockResolvedValue(card({ phase: "PAUSED" }));
    const m = await meta();
    expect(m.robots).toEqual({ index: false, follow: true });
    expect(m.alternates?.canonical).toBe("/sahas/feed-stray-animals");
  });

  it("keeps an unknown campaign (soft 404) out of search", async () => {
    api.detail.mockRejectedValue(new ApiError(404, "not found"));
    expect((await meta("nope")).robots).toEqual({ index: false, follow: true });
  });

  it("does not noindex when the lookup merely fails (backend down), and keeps the canonical", async () => {
    api.detail.mockRejectedValue(new Error("network"));
    const m = await meta();
    expect(m.robots).toBeUndefined();
    expect(m.alternates?.canonical).toBe("/sahas/feed-stray-animals");
  });

  it("is noindex and makes no request when the Sahas feature is off", async () => {
    flags.sahas = false;
    expect((await meta()).robots).toEqual({ index: false, follow: false });
    expect(api.detail).not.toHaveBeenCalled();
  });
});

/** The text the server puts in the first HTML, before any browser JavaScript runs. */
const firstHtml = async () => {
  const page = SahasCampaignPage({ params: Promise.resolve({ slug: "blankets", locale: "en" }) }) as ReactElement<{ firstView: ReactElement<object> }>;
  const view = page.props.firstView;
  const out = await (view.type as (p: object) => Promise<ReactNode>)(view.props);
  return renderToStaticMarkup(createElement("div", null, out));
};

describe("/sahas/[slug] first HTML", () => {
  beforeEach(() => { api.detail.mockReset(); flags.sahas = true; });

  it("has the heading, the whole story, items, questions and a link to the hub", async () => {
    const story = `Cold nights. ${"More words here. ".repeat(60)}The end.`;
    api.detail.mockResolvedValue({
      ...card({ title: "Blankets" }), description: story,
      items: [{ driveId: 1, itemName: "Blanket", quantityNeeded: 40 }],
      page: { faqs: [{ question: "Who gets the blankets?", answer: "People sleeping outdoors." }, { question: "Empty", answer: null }] },
    });
    const html = await firstHtml();
    expect(html.match(/<h1/g)).toHaveLength(1);
    for (const t of ["Blankets</h1>", "The end.", "Blanket: 40", "Who gets the blankets?", "People sleeping outdoors.", 'href="/sahas"']) expect(html).toContain(t);
    expect(html).not.toContain("Empty");
    expect(html).not.toContain("<noscript");
  });

  it("shows only the skeleton for a paused campaign and when the lookup fails", async () => {
    api.detail.mockResolvedValue({ ...card({ phase: "PAUSED" }), items: [] });
    expect(await firstHtml()).toBe("<div>loading</div>");
    api.detail.mockRejectedValue(new Error("network"));
    expect(await firstHtml()).toBe("<div>loading</div>");
  });
});
