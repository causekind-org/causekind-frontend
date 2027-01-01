// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { WhatsAppDeliveryTick } from "./WhatsAppDeliveryTick";
import { whatsAppErrorInWords } from "./whatsAppErrors";

afterEach(cleanup);

it("shows the code and what it means, wherever the code is in the text", () => {
  expect(whatsAppErrorInWords("Meta code 131049")).toBe("131049: Meta limited marketing messages to this person. Wait at least 24 hours, then try once");
  expect(whatsAppErrorInWords("Test not sent (Meta code 132016). Check the Message history for this number."))
    .toBe("Test not sent (132016: Meta switched this template off for good because of low quality. Make a new one). Check the Message history for this number.");
  expect(whatsAppErrorInWords("HTTP 401 (code 190) Error validating access token")).toContain("(190: The WhatsApp access token has expired");
});

it("keeps an unknown code, and leaves other text alone", () => {
  expect(whatsAppErrorInWords("Meta code 999")).toMatch(/^999: No meaning saved here/);
  expect(whatsAppErrorInWords("Meta code unknown")).toBe("Meta code unknown");
  expect(whatsAppErrorInWords("Got a campaign in the last 7 days")).toBe("Got a campaign in the last 7 days");
  expect(whatsAppErrorInWords(null)).toBe("");
});

it("says the code and meaning under a message in the inbox", () => {
  render(<WhatsAppDeliveryTick status="failed:131026" withReason />);
  expect(screen.getByText(/^Not delivered\. 131026: This number cannot get the message/)).toBeTruthy();
  cleanup();
  render(<WhatsAppDeliveryTick status="failed" withReason />);
  expect(screen.getByText("Not delivered")).toBeTruthy();
});
