type QuoteRow = { status: string; quote?: { expires_at: string } | null };

export function quoteIsExpired(expiresAt: string | undefined, now: number): boolean {
  const deadline = Date.parse(expiresAt ?? "");
  return !Number.isFinite(deadline) || deadline <= now;
}

// Only the next deadline needs a timer. Cap long waits to the browser timer range.
export function nextQuoteDelay(rows: readonly QuoteRow[], now: number): number | null {
  let nearest = Infinity;
  for (const row of rows) {
    if (row.status !== "quoted" || !row.quote) continue;
    const deadline = Date.parse(row.quote.expires_at);
    if (deadline > now) nearest = Math.min(nearest, deadline);
  }
  return Number.isFinite(nearest) ? Math.min(nearest - now, 2_147_483_647) : null;
}
