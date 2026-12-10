export interface QuoteRequestValidationItem {
  checkIn: string;
  checkOut: string;
  guests: number;
  capacity: number;
}

export function validIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function canSubmitQuoteRequest(
  items: QuoteRequestValidationItem[],
  contactName: string,
  contactEmail: string,
  today = new Date().toISOString().slice(0, 10),
): boolean {
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim());

  if (!items.length || contactName.trim().length < 2 || !validEmail) {
    return false;
  }

  const [first] = items;
  return items.every(
    (item) =>
      validIsoDate(item.checkIn) &&
      validIsoDate(item.checkOut) &&
      item.checkIn >= today &&
      item.checkIn < item.checkOut &&
      Date.parse(item.checkOut) - Date.parse(item.checkIn) <= 366 * 86400000 &&
      Number.isInteger(item.guests) &&
      item.guests > 0 &&
      item.guests <= item.capacity &&
      item.checkIn === first.checkIn &&
      item.checkOut === first.checkOut,
  );
}
