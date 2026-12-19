import { afterEach, expect, it, vi } from "vitest";
import type { FundraiserDetail } from "@/lib/api";
import { GET } from "@/app/api/staging/campaign-story/52/[file]/route";
import { stagingDetail, stagingHost, stagingPhotos } from "./stagingPhotos";
import { plainStory, storyPhotos } from "./storyText";

const local = "http://localhost:8080/local-uploads/";
const detail = {
  card: { id: 52, coverUrl: local + "campaign-covers/52/fcd59b83-a00b-41b1-968c-0a8c964f9838.webp" },
  story: "Intro\n" + [...stagingPhotos.keys()].map(file => `![](${local}campaign-story/52/${file})`).join("\n"),
} as FundraiserDetail;

function load(file: string, host = stagingHost) {
  return GET(new Request("https://" + host, { headers: { host } }), { params: Promise.resolve({ file }) });
}

afterEach(() => { vi.unstubAllEnvs(); });

it("serves the three illustrated story photos with the first also used as the cover", async () => {
  vi.stubEnv("STAGING_PASSWORD", "test");
  const result = stagingDetail(detail, stagingHost);
  const photos = storyPhotos(result.story);
  expect(photos).toHaveLength(3);
  expect(plainStory(result.story)).toBe("Intro");
  expect(result.card.coverUrl).toEqual(photos[0].url);
  expect(new Set(photos.map(p => p.url)).size).toBe(3);
  for (const photo of photos) {
    expect(photo.alt).toContain("Illustrative image");
    expect(photo.url).toMatch(/^https:\/\/staging\.causekind\.com\/api\/staging\/campaign-story\/52\//);
    const response = await load(photo.url.split("/").pop()!);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(Buffer.from(await response.arrayBuffer()).toString("ascii", 8, 12)).toBe("WEBP");
  }
});

it("leaves production, other fundraisers and replacement uploads alone", () => {
  expect(stagingDetail(detail, "causekind.com")).toBe(detail);
  const other = { ...detail, card: { ...detail.card, id: 53 } };
  expect(stagingDetail(other, stagingHost)).toBe(other);
  const newer = { ...detail, card: { ...detail.card, coverUrl: "https://example.com/new.webp" }, story: "Updated" };
  expect(stagingDetail(newer, stagingHost)).toEqual(newer);
});

it("requires a configured staging host and a known file", async () => {
  const file = [...stagingPhotos.keys()][0];
  vi.stubEnv("STAGING_PASSWORD", "");
  expect((await load(file)).status).toBe(404);
  vi.stubEnv("STAGING_PASSWORD", "test");
  expect((await load(file, "causekind.com")).status).toBe(404);
  expect((await load("../another.webp")).status).toBe(404);
});
