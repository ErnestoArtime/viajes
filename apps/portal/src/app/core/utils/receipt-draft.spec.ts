import { describe, expect, it } from "vitest";
import { receiptSnapshot, sameReceiptSnapshot, type ReceiptBooking } from "./receipt-draft";

const row: ReceiptBooking = {
  id: "reserva-prueba", status: "confirmed",
  quote: { id: "cotización-a", amount: 120.30, currency: "USD" }, payments: [],
};

describe("borrador de cobro manual", () => {
  const opened = receiptSnapshot(row);
  it("no invalida la recarga de un registro sin cambios", () => {
    expect(opened?.outstanding).toBe(120.30);
    expect(sameReceiptSnapshot(opened, receiptSnapshot({ ...row }))).toBe(true);
  });
  it("bloquea reservas canceladas o sin saldo", () => {
    for (const edited of [{ ...row, status: "cancelled" }, { ...row, payments: [{ amount: 120.30 }] }]) {
      expect(sameReceiptSnapshot(opened, receiptSnapshot(edited))).toBe(false);
    }
  });
  it("pide otra revisión ante una cotización, moneda o saldo distintos", () => {
    for (const edited of [
      { ...row, quote: { ...row.quote!, id: "cotización-b" } },
      { ...row, quote: { ...row.quote!, currency: "CUP" } },
      { ...row, payments: [{ amount: 30.10 }] },
    ]) expect(sameReceiptSnapshot(opened, receiptSnapshot(edited))).toBe(false);
  });
});
