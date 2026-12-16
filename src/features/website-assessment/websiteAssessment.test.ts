import { afterEach, describe, expect, it, vi } from "vitest";
import { candidateApi, CandidateApiError, query } from "./api";
import { labelOf, relative, unit } from "./format";
import { isTaskPath } from "@/lib/taskPaths";

afterEach(() => vi.unstubAllGlobals());

function respond(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json", ...headers },
  });
}

describe("website assessment helpers", () => {
  it("builds query strings from set values only", () => {
    expect(query({ mode: "QA", q: "", page: 0, staff: undefined, flagged: false, campaign: null })).toBe("?mode=QA&page=0&flagged=false");
    expect(query({})).toBe("");
  });

  it("labels values from the server's lists and falls back to readable text", () => {
    const list = [{ value: "NEEDS_INFO", label: "Needs more info", description: null }];
    expect(labelOf(list, "NEEDS_INFO")).toBe("Needs more info");
    expect(labelOf(list, "WONT_FIX")).toBe("Wont fix");
    expect(labelOf(list, null)).toBe("—");
  });

  it("uses the mode's own words", () => {
    expect(unit("QA", true)).toBe("bugs");
    expect(unit("UIUX", false, true)).toBe("Issue");
  });

  it("says how far away a time is", () => {
    const now = Date.parse("2026-12-16T00:00:00Z");
    expect(relative("2026-12-19T00:00:00Z", now)).toBe("in 3 days");
    expect(relative("2026-12-15T22:00:00Z", now)).toBe("2 hours ago");
  });

  it("treats candidate pages as task pages, with or without a locale", () => {
    expect(isTaskPath("/website-assessment")).toBe(true);
    expect(isTaskPath("/website-assessment/join/abcdefghjkmn")).toBe(true);
    expect(isTaskPath("/hi/website-assessment/terms")).toBe(true);
  });
});

describe("candidate API client", () => {
  it("sends the link token in a header, never with cookies", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(200, { mode: "QA", reports: [] }));
    vi.stubGlobal("fetch", fetchMock);
    await candidateApi.session("tok-123");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/website-assessment\/session$/);
    expect((init.headers as Record<string, string>)["X-Assessment-Token"]).toBe("tok-123");
    expect(init.credentials).toBe("omit");
    expect(url).not.toContain("tok-123");
  });

  it("keeps the API's code, field messages and wait time on a failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(429, {
      code: "ASSESSMENT_CODE_TOO_SOON", message: "Please wait before asking for another code.", retryAfterSeconds: 42,
    })));
    const err = await candidateApi.sendCode("abcdefghjkmn", "a@example.test").catch(e => e);
    expect(err).toBeInstanceOf(CandidateApiError);
    expect(err.code).toBe("ASSESSMENT_CODE_TOO_SOON");
    expect(err.retryAfter).toBe(42);
    expect(err.message).toBe("Please wait before asking for another code.");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(400, {
      code: "VALIDATION_FAILED", message: "We couldn't read that request", fieldErrors: [{ field: "title", message: "Give the report a short title." }],
    })));
    const err2 = await candidateApi.reply("t", 1, "x").catch(e => e);
    expect(err2.fields).toEqual({ title: "Give the report a short title." });
    expect(err2.message).toBe("Give the report a short title.");
  });

  it("reads Retry-After when the body has no wait time", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(429, { code: "RATE_LIMITED", message: "Too many requests." }, { "Retry-After": "30" })));
    const err = await candidateApi.join("abcdefghjkmn").catch(e => e);
    expect(err.retryAfter).toBe(30);
  });

  it("uploads a report as JSON part plus screenshot part", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(201, { id: 7 }));
    vi.stubGlobal("fetch", fetchMock);
    const file = new File([new Uint8Array([137, 80, 78, 71])], "shot.png", { type: "image/png" });
    await candidateApi.file("tok", {
      title: "Broken button", pageUrl: "https://example.test/", category: "FUNCTIONAL", severity: "HIGH", priority: "P2",
      description: "The button does nothing at all.", expectedResult: "It saves", actualResult: "Nothing",
    }, file);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const fd = init.body as FormData;
    expect(fd.get("screenshot")).toBeInstanceOf(File);
    const part = fd.get("report") as Blob;
    expect(part.type).toBe("application/json");
    expect(JSON.parse(await part.text()).title).toBe("Broken button");
    // The browser sets the multipart boundary itself.
    expect((init.headers as Record<string, string>)["Content-Type"]).toBeUndefined();
  });

  it("reports a network failure in plain words", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err = await candidateApi.session("t").catch(e => e);
    expect(err).toBeInstanceOf(CandidateApiError);
    expect(err.status).toBe(0);
  });
});
