import { validIsoDate } from "./quote-request.validation";

export interface StayCriteria {
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
}
export const emptyStay: StayCriteria = { checkIn: "", checkOut: "", guests: 1, rooms: 1 };

export function isAccommodation(category: string): boolean {
  return ["hotel", "hostal", "villa"].includes(category);
}
export function count(value: unknown, maximum = 99): number {
  const number = typeof value === "string" || typeof value === "number" ? Number(value) : NaN;
  return Number.isSafeInteger(number) && number >= 1 ? Math.min(number, maximum) : 1;
}
export function readStay(read: (name: keyof StayCriteria) => unknown): StayCriteria {
  const checkIn = read("checkIn");
  const checkOut = read("checkOut");
  return {
    checkIn: typeof checkIn === "string" && validIsoDate(checkIn) ? checkIn : "",
    checkOut: typeof checkOut === "string" && validIsoDate(checkOut) ? checkOut : "",
    guests: count(read("guests"), Number.MAX_SAFE_INTEGER),
    rooms: count(read("rooms")),
  };
}
export function sameStay(a: StayCriteria, b: StayCriteria): boolean {
  return a.checkIn === b.checkIn && a.checkOut === b.checkOut && a.guests === b.guests && a.rooms === b.rooms;
}
export function combineStays(items: readonly { stay?: StayCriteria }[], fallbackRooms = 1) {
  const selected = items.flatMap(({ stay }) => stay ? [stay] : []);
  const stay = selected[0] ?? { ...emptyStay, rooms: fallbackRooms };
  return { stay, conflict: selected.some((other) => !sameStay(stay, other)) };
}
export function validStayDates(stay: Pick<StayCriteria, "checkIn" | "checkOut">, minDate: string): boolean {
  return validIsoDate(stay.checkIn) && validIsoDate(stay.checkOut) && stay.checkIn >= minDate &&
    stay.checkIn < stay.checkOut && Date.parse(stay.checkOut) - Date.parse(stay.checkIn) <= 366 * 86400000;
}
const cubaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Havana", year: "numeric", month: "2-digit", day: "2-digit" });
export function accommodationDate(now = new Date()): string {
  const parts = cubaDay.formatToParts(now);
  return ["year","month","day"].map((type) => parts.find((part) => part.type === type)?.value ?? "").join("-");
}
export function validItineraryDate(date: string, minDate = accommodationDate()): boolean {
  return validIsoDate(date) && date >= minDate;
}

const readableDay = new Intl.DateTimeFormat("es-CU", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
export function formatStayDate(value: string): string {
  return validIsoDate(value) ? readableDay.format(new Date(value + "T00:00:00Z")) : "Por definir";
}

/** Human-readable civil dates; never reinterpret a stay in the device time zone. */
export function stayRangeLabel(start: string, end: string): string {
  if (!validIsoDate(start)) return validIsoDate(end) ? "Salida: " + formatStayDate(end) : "";
  if (!validIsoDate(end)) return "Entrada: " + formatStayDate(start);
  if (start.slice(0, 7) === end.slice(0, 7)) {
    const month = new Intl.DateTimeFormat("es-CU", {month: "short", timeZone: "UTC"})
      .format(new Date(end + "T00:00:00Z")).replace(/\.$/, "");
    return Number(start.slice(8)) + "–" + Number(end.slice(8)) + " " + month + " " + end.slice(0, 4);
  }
  return formatStayDate(start) + " → " + formatStayDate(end);
}
