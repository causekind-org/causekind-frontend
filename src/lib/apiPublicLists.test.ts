import { afterEach, describe, expect, it, vi } from "vitest";
import { fundraisers, getPublicItemRequests, invalidateRequestCache, isSlowRequestError, monthlyMissions } from "./api";

/** What a gateway or a restarting backend can answer with a cheerful 200. */
const answer = (body: string, type = "application/json") =>
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(body, { status: 200, headers: { "Content-Type": type } })));

afterEach(() => { vi.unstubAllGlobals(); invalidateRequestCache(); });

describe.each([
  ["needs", () => getPublicItemRequests()],
  ["fundraisers", () => fundraisers.live()],
  ["monthly missions", () => monthlyMissions.list()],
])("the public list of %s", (_, load) => {
  it.each([
    ["an object", '{"message":"Service is starting"}', "application/json"],
    ["a web page", "<html>Back soon</html>", "text/html"],
    ["nothing", "", "application/json"],
    ["a list", '[{"id":7}]', "application/json"],
    ["an empty list", "[]", "application/json"],
  ])("when a 200 brings %s", async (name, body, type) => {
    answer(body, type);
    const result = await load().catch((e: unknown) => e);
    if (name.endsWith("list")) expect(result).toEqual(JSON.parse(body));
    else expect(isSlowRequestError(result)).toBe(true); // callers then use their own fallback
  });
});
