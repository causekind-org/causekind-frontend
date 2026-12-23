import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LISTING_STATUSES, LISTING_VIEWS, MATCH_STATUSES, MATCH_VIEWS, OFFER_NEEDS_ACTION, OFFER_STATUSES, OFFER_VIEWS,
  REQUEST_STATUSES, REQUEST_VIEWS, inView, statusName,
} from "./adminStatuses";

const QUEUES = [
  { name: "requests", enumName: "RequestStatus", statuses: REQUEST_STATUSES, views: REQUEST_VIEWS },
  { name: "listings", enumName: "InKindStatus", statuses: LISTING_STATUSES, views: LISTING_VIEWS },
  { name: "matches", enumName: "FulfilmentStatus", statuses: MATCH_STATUSES, views: MATCH_VIEWS },
  { name: "offers", enumName: "OfferStatus", statuses: OFFER_STATUSES, views: OFFER_VIEWS },
];

describe.each(QUEUES)("$name status views", ({ enumName, statuses, views }) => {
  it("puts every status in exactly one view, so nothing disappears", () => {
    for (const status of statuses) {
      const named = views.filter((v) => v.statuses.includes(status)).map((v) => v.key);
      expect(named, status).toHaveLength(status === "DRAFT" ? 0 : 1);
    }
  });

  it("names no status the backend doesn't have", () => {
    for (const v of views) for (const s of v.statuses) expect(statuses, `${v.key}: ${s}`).toContain(s);
  });

  // The backend project sits next to this one on developer machines, not in every build.
  const file = resolve(process.cwd(), `../causekind-backend/src/main/java/com/causekind/backend/model/${enumName}.java`);
  it.skipIf(!existsSync(file))("lists the same statuses as the backend enum", () => {
    const body = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "").split(/enum\s+\w+\s*\{/)[1].split(/[;}]/)[0];
    expect([...statuses].sort()).toEqual(body.split(",").map((s) => s.trim()).filter(Boolean).sort());
  });
});

describe("admin status rules", () => {
  it("counts handovers that went wrong as needing action", () => {
    expect(OFFER_NEEDS_ACTION).toEqual(expect.arrayContaining(["HANDOVER_AT_RISK", "ISSUE_RAISED", "PENDING_ADMIN_APPROVAL"]));
  });
  it("shows everything, drafts included, under All", () => {
    expect(inView(REQUEST_VIEWS.at(-1)!, "DRAFT")).toBe(true);
    expect(inView(LISTING_VIEWS.at(-1)!, "DRAFT")).toBe(true);
  });
  it("writes statuses in plain words", () => {
    expect(statusName("PUBLIC_REQUEST")).toBe("Open to donors");
    expect(statusName("MATCH_IN_PROGRESS")).toBe("Match in progress");
  });
});
