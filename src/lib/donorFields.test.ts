import { describe, expect, it } from "vitest";
import { donorPhone, validDonorPhone } from "./donorFields";

describe("donor phone", () => {
  it("keeps 10 digits, however the number is typed or pasted", () => {
    expect(donorPhone("98765432101234567")).toBe("9876543210");
    expect(donorPhone("98765 43210")).toBe("9876543210");
    expect(donorPhone("09876543210")).toBe("9876543210");
    expect(donorPhone("919876543210")).toBe("9876543210");
    expect(donorPhone("+91 98765 43210 99")).toBe("+919876543210");
    expect(donorPhone("+44 7911 123456")).toBe("+447911123456");
  });

  it("takes an Indian mobile or a foreign number with its country code, nothing else", () => {
    for (const ok of ["9876543210", "+919876543210", "+447911123456"]) expect(validDonorPhone(ok), ok).toBe(true);
    for (const bad of ["", "1234567", "987654321", "1111111111", "+911234567890", "+91987654321", "+1234567", "98765432101"])
      expect(validDonorPhone(bad), bad).toBe(false);
  });
});
