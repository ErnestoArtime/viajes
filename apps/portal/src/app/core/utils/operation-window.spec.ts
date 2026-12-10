import { describe, expect, it } from "vitest";
import { operationWindow, quoteDeadline } from "./operation-window";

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
