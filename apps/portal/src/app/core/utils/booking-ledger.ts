/** API amounts use one quote currency and at most two decimals (PostgreSQL numeric). */
export function bookingLedger(total: number | string, payments: ReadonlyArray<{amount: number | string}>) {
  const cents = (value: number | string) => Math.round(Number(value) * 100);
  const paid = payments.reduce((sum, row) => sum + cents(row.amount), 0);
  return {paid: paid / 100, outstanding: Math.max(0, cents(total) - paid) / 100};
}

/** Only accept generated references from the arrivals dashboard; never contact details. */
export function arrivalReference(value: string | null): string {
  return value && /^VJ-[A-F0-9]{10}$/.test(value) ? value : "";
}
