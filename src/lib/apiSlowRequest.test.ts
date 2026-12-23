import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getNgoOverview, getMyNgoDrives, hideOffer, SLOW_REQUEST_MESSAGE, isSlowRequestError, GET_RETRY_DELAYS_MS, invalidateRequestCache } from "./api";

function timeout() {
  const e = new Error("signal timed out");
  e.name = "TimeoutError";
  return e;
}
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

beforeEach(() => { vi.useFakeTimers(); invalidateRequestCache(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** Runs a call to completion, skipping the retry waits. */
async function settle<T>(p: Promise<T>): Promise<T | unknown> {
  const caught = p.catch((e: unknown) => e);
  await vi.runAllTimersAsync();
  return caught;
}

describe("request: slow or dropped requests", () => {
  it("retries a GET once after a timeout, then succeeds", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(timeout()).mockResolvedValueOnce(ok({ liveDrives: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await settle(getNgoOverview())).toEqual({ liveDrives: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("after every retry times out shows the friendly message, never the raw one", async () => {
    const fetchMock = vi.fn().mockRejectedValue(timeout());
    vi.stubGlobal("fetch", fetchMock);
    const err = await settle(getMyNgoDrives());
    expect(fetchMock).toHaveBeenCalledTimes(1 + GET_RETRY_DELAYS_MS.length);
    expect(isSlowRequestError(err)).toBe(true);
    expect((err as Error).message).toBe(SLOW_REQUEST_MESSAGE);
    expect((err as Error).message).not.toMatch(/signal timed out/);
  });

  it("a network error (TypeError) is retried the same way", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(ok([]));
    vi.stubGlobal("fetch", fetchMock);
    expect(await settle(getMyNgoDrives())).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("waits before retrying instead of hammering a dropped connection", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(timeout()).mockResolvedValueOnce(ok([]));
    vi.stubGlobal("fetch", fetchMock);
    const p = getMyNgoDrives();
    await vi.advanceTimersByTimeAsync(GET_RETRY_DELAYS_MS[0] - 1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(p).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("never repeats a write", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetchMock);
    const err = await settle(hideOffer(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(isSlowRequestError(err)).toBe(true);
  });
});
