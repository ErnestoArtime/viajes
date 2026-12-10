const havanaDate = new Intl.DateTimeFormat("en", {
  timeZone: "America/Havana",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const havanaTime = new Intl.DateTimeFormat("es", {
  timeZone: "America/Havana",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function havanaCalendarDate(now: Date): string {
  const parts = Object.fromEntries(
    havanaDate.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return `${parts["year"]}-${parts["month"]}-${parts["day"]}`;
}

export function operationWindow(now: Date) {
  const today = havanaCalendarDate(now);
  return {
    today,
    now: now.toISOString(),
    quoteCutoff: new Date(now.getTime() + 48 * 3_600_000).toISOString(),
  };
}

export function quoteDeadline(expiresAt: string): string {
  return havanaTime.format(new Date(expiresAt));
}
