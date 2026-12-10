import { describe, expect, it } from "vitest";
import { arrivalReference, bookingLedger } from "./booking-ledger";

describe("booking desk", () => {
  it("keeps cents exact after partial payments", () => {
    expect(bookingLedger("120.30", [{amount:"30.10"}])).toEqual({paid:30.10,outstanding:90.20});
    expect(bookingLedger(0.3, [{amount:0.1},{amount:0.2}])).toEqual({paid:0.3,outstanding:0});
    expect(bookingLedger(120, [])).toEqual({paid:0,outstanding:120});
  });
  it("accepts complete generated public booking references only", () => {
    expect(arrivalReference("VJ-123A456B78")).toBe("VJ-123A456B78");
    for (const value of [null, "", "viajera@example.invalid", "VJ-%", "vj-123a456b78"]) expect(arrivalReference(value)).toBe("");
  });
});
