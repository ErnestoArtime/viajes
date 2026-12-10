import { describe, expect, it } from "vitest";
import { canCompleteStay } from "./stay-completion";
describe("availability after a stay", () => {
  it("uses Havana's local checkout date even when UTC is on the following day", () => {
    expect(canCompleteStay("2026-07-19", new Date("2026-07-19T03:30:00Z"))).toBe(false);
    expect(canCompleteStay("2026-07-19", new Date("2026-07-19T05:30:00Z"))).toBe(true);
  });
  it("does not offer completion without a checkout date", () => {
    expect(canCompleteStay("")).toBe(false);
  });
});
