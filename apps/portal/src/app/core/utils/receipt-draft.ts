import { bookingLedger } from "./booking-ledger";

export type ReceiptBooking = {
  id: string;
  status: string;
  quote: { id: string; amount: number; currency: string } | null;
  payments: ReadonlyArray<{ amount: number | string }>;
};

export function receiptSnapshot(row: ReceiptBooking) {
  const q = row.quote;
  if (!q?.id || !q.currency || !Number.isFinite(q.amount) ||
      !["accepted", "confirmed", "completed"].includes(row.status)) return null;
  const { outstanding } = bookingLedger(q.amount, row.payments);
  if (!Number.isFinite(outstanding) || outstanding <= 0) return null;
  return { id: row.id, quoteId: q.id, currency: q.currency, total: q.amount, outstanding };
}

export function sameReceiptSnapshot(
  opened: ReturnType<typeof receiptSnapshot>,
  current: ReturnType<typeof receiptSnapshot>,
): boolean {
  return !!opened && !!current && opened.id === current.id &&
    opened.quoteId === current.quoteId && opened.currency === current.currency &&
    opened.total === current.total && opened.outstanding === current.outstanding;
}
