import { describe, expect, it } from "vitest";
import { nextQuoteDelay, quoteIsExpired } from "./quote-clock";

describe("the quote countdown", () => {
  const start = Date.parse("2027-01-20T23:00:00Z");
  const quote = (ms: number, status = "quoted") => ({
    status, quote: { expires_at: new Date(start + ms).toISOString() },
  });

  it("expires at the exact instant and skips overdue quotes on return", () => {
    const rows = [quote(2500), quote(90, "confirmed"), quote(1000), quote(-1)];
    expect(nextQuoteDelay(rows, start)).toBe(1000);
    expect(quoteIsExpired(rows[2].quote.expires_at, start + 999)).toBe(false);
    expect(quoteIsExpired(rows[2].quote.expires_at, start + 1000)).toBe(true);
    expect(nextQuoteDelay(rows, start + 1000)).toBe(1500);
    expect(nextQuoteDelay(rows, start + 2501)).toBeNull();
  });

  it("treats missing dates as expired and bounds long timer delays", () => {
    expect(quoteIsExpired(undefined, start)).toBe(true);
    expect(quoteIsExpired("invalid", start)).toBe(true);
    expect(nextQuoteDelay([quote(4_000_000_000)], start)).toBe(2_147_483_647);
  });
});
