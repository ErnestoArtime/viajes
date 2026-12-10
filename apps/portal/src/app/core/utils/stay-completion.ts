const havanaDate = new Intl.DateTimeFormat("en", {
  timeZone: "America/Havana", year: "numeric", month: "2-digit", day: "2-digit",
});

/** Hotel dates are Havana calendar dates, not dates in the operator's browser zone. */
export function canCompleteStay(checkOut: string, now: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) return false;
  const parts = Object.fromEntries(havanaDate.formatToParts(now).map(({type, value}) => [type, value]));
  return checkOut <= `${parts["year"]}-${parts["month"]}-${parts["day"]}`;
}
