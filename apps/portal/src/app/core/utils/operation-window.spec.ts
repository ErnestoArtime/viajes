import { describe, expect, it } from "vitest";
import { operationWindow, quoteDeadline, quoteDeadlineFromHavanaInput } from "./operation-window";

describe("Bandeja de operaciones", () => {
  it("cambia de día en La Habana, no en UTC", () => {
    expect(operationWindow(new Date("2026-07-13T03:59:59Z")).today).toBe(
      "2026-07-12",
    );
    expect(operationWindow(new Date("2026-07-13T04:00:00Z")).today).toBe(
      "2026-07-13",
    );
  });

  it("conserva 48 horas reales y muestra la hora local", () => {
    const now = new Date("2026-07-13T03:59:59Z");
    expect(operationWindow(now).quoteCutoff).toBe("2026-07-15T03:59:59.000Z");
    expect(quoteDeadline("2026-07-13T22:30:00Z")).toContain("18:30");
  });
});

describe("Vencimiento escrito en hora de La Habana", () => {
  it.each([
    ["2027-01-20T18:00", "2027-01-20T23:00:00.000Z"],
    ["2026-07-13T18:30", "2026-07-13T22:30:00.000Z"],
  ])("convierte %s sin usar la zona del dispositivo", (input, expected) => {
    expect(quoteDeadlineFromHavanaInput(input)?.toISOString()).toBe(expected);
  });
  it.each(["", "2026-02-30T18:00", "2026-07-13T24:00", "2026-07-13T18:30Z",
    "2026-03-08T00:30", "2026-11-01T00:30"])("rechaza %s", (input) => {
    expect(quoteDeadlineFromHavanaInput(input)).toBeNull();
  });
});
