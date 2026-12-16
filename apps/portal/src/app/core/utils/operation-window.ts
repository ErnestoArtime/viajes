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

const havanaOffset = new Intl.DateTimeFormat("en", {
  timeZone: "America/Havana",
  timeZoneName: "longOffset",
});

function offsetAt(timestamp: number): number | null {
  const zone = havanaOffset.formatToParts(timestamp).find(({ type }) => type === "timeZoneName")?.value;
  if (zone === "GMT") return 0;
  const match = /^GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(zone ?? "");
  if (!match) return null;
  const [, sign, hour, minute, second] = match;
  return (sign === "-" ? -1 : 1) *
    (Number(hour) * 3600 + Number(minute) * 60 + Number(second ?? 0)) * 1000;
}

/** datetime-local is Havana civil time. Reject invalid, skipped and repeated clock times. */
export function quoteDeadlineFromHavanaInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const wallClock = new Date(value + ":00.000Z");
  const nominal = wallClock.getTime();
  if (!Number.isFinite(nominal) || wallClock.toISOString().slice(0, 16) !== value) {
    return null;
  }

  const day = 86_400_000;
  const offsets = new Set([nominal - day, nominal, nominal + day].map(offsetAt));
  const matches: number[] = [];
  for (const offset of offsets) {
    if (offset === null) continue;
    const candidate = nominal - offset;
    if (offsetAt(candidate) === offset) matches.push(candidate);
  }
  return matches.length === 1 ? new Date(matches[0]) : null;
}
