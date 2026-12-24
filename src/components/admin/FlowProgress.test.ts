import { describe, expect, it } from "vitest";
import { flowStep } from "./FlowProgress";

describe("flowStep", () => {
  it("places a request on its step", () => {
    expect(flowStep("request", "PENDING_VERIFICATION")).toMatchObject({ step: 2, label: "Step 2/5 – Verification" });
    expect(flowStep("request", "PUBLIC_REQUEST").step).toBe(3);
    expect(flowStep("request", "FULFILLED")).toMatchObject({ done: true, label: "Completed" });
    expect(flowStep("request", "REJECTED")).toMatchObject({ broken: true, label: "Rejected" });
  });
  it("places listings and matches", () => {
    expect(flowStep("listing", "AVAILABLE").label).toBe("Step 3/5 – Live");
    expect(flowStep("listing", "DONATED").done).toBe(true);
    expect(flowStep("match", "IN_TRANSIT").label).toBe("Step 4/5 – On the way");
    expect(flowStep("match", "DONOR_REJECTED").broken).toBe(true);
  });
});
