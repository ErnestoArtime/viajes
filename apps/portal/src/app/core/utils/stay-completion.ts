import { havanaCalendarDate } from "./operation-window";

/** Hotel dates are Havana calendar dates, not dates in the operator's browser zone. */
export function canCompleteStay(
  checkOut: string,
  now: Date = new Date(),
): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(checkOut) && checkOut <= havanaCalendarDate(now)
  );
}
