import { describe, expect, it } from "vitest";
import { csvCell, escapeHtml } from "./download";
describe("untrusted traveler data in exports", () => {
  it("neutralizes spreadsheet formulas and quotes cells", () => {
    expect(csvCell('=HYPERLINK("https://example.com")')).toBe(
      '"\'=HYPERLINK(""https://example.com"")"',
    );
    expect(csvCell(" +SUM(A1:A2)")).toBe('"\' +SUM(A1:A2)"');
    expect(csvCell('Ana, "Pérez"')).toBe('"Ana, ""Pérez"""');
  });
  it("escapes names and conditions before rendering a downloadable voucher", () => {
    expect(escapeHtml('<img src=x onerror="alert(1)">')).toBe(
      "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;",
    );
    expect(escapeHtml("Ana & Luis")).toBe("Ana &amp; Luis");
  });
});
