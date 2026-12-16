import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uploadOfferVideoBytes, VIDEO_UPLOAD_RETRY_DELAYS_MS, type OfferVideoSlot } from "./api";

type Outcome = { status: number } | "drop";

/** A minimal XMLHttpRequest that plays one scripted outcome per send(). */
function stubXhr(outcomes: Outcome[]) {
  const sent: number[] = [];
  class FakeXhr {
    status = 0;
    upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    open() {}
    setRequestHeader() {}
    abort() { this.onabort?.(); }
    send() {
      sent.push(1);
      const o = outcomes.shift() ?? { status: 200 };
      queueMicrotask(() => {
        this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 });
        if (o === "drop") this.onerror?.();
        else { this.status = o.status; this.onload?.(); }
      });
    }
  }
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  return sent;
}

const slot: OfferVideoSlot = { mediaId: 1, uploadUrl: "https://s3.example/put", contentType: "video/webm", maxBytes: 1e8, expiresAt: "" };

async function settle(p: Promise<unknown>) {
  const caught = p.then(() => "ok", (e: unknown) => e);
  await vi.runAllTimersAsync();
  return caught;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("uploadOfferVideoBytes on a weak connection", () => {
  it("reports progress and finishes at 100%", async () => {
    stubXhr([{ status: 200 }]);
    const progress: number[] = [];
    expect(await settle(uploadOfferVideoBytes(slot, new Blob(["x"]), f => progress.push(f)))).toBe("ok");
    expect(progress).toContain(0.5);
    expect(progress.at(-1)).toBe(1);
  });

  it("retries a dropped connection and then succeeds", async () => {
    const sent = stubXhr(["drop", { status: 503 }, { status: 200 }]);
    expect(await settle(uploadOfferVideoBytes(slot, new Blob(["x"])))).toBe("ok");
    expect(sent).toHaveLength(3);
  });

  it("gives up with a plain message after the last retry", async () => {
    const sent = stubXhr(Array(10).fill("drop"));
    const err = await settle(uploadOfferVideoBytes(slot, new Blob(["x"])));
    expect(sent).toHaveLength(1 + VIDEO_UPLOAD_RETRY_DELAYS_MS.length);
    expect((err as Error).message).toMatch(/signal is better/);
  });

  it("does not retry a refusal (4xx)", async () => {
    const sent = stubXhr([{ status: 403 }]);
    const err = await settle(uploadOfferVideoBytes(slot, new Blob(["x"])));
    expect(sent).toHaveLength(1);
    expect((err as Error).message).toMatch(/403/);
  });
});
