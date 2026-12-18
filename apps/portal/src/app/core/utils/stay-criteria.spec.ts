import { describe, expect, it } from "vitest";
import { accommodationDate, combineStays, readStay, stayRangeLabel, validItineraryDate, validStayDates } from "./stay-criteria";
import { normalizeTravelState } from "./travel-state";

const stay = {checkIn: "2027-01-19", checkOut: "2027-01-22", guests: 3, rooms: 2};
const get = (name: keyof typeof stay) => stay[name];

describe("datos de alojamiento", () => {
  it("conserva fechas, huéspedes y habitaciones al serializar el carrito", () => {
    const selection = readStay(get);
    const state = normalizeTravelState({cart:[{listingId:"hotel-1", quantity:2, stay:selection}]}, new Set(["hotel-1"]));
    expect(state.cart[0].stay).toEqual(stay);
    expect(combineStays(state.cart)).toEqual({stay, conflict:false});
  });
  it("detecta alternativas incompatibles y sigue leyendo carritos viejos", () => {
    expect(combineStays([{}, {stay}, {stay:{...stay, rooms:1}}]).conflict).toBe(true);
    expect(combineStays([{}], 2).stay).toEqual({checkIn:"",checkOut:"",guests:1,rooms:2});
  });
  it("impide fechas inventadas, pasadas o fuera de rango y usa el día civil de Cuba", () => {
    expect(readStay((name) => name === "checkIn" ? "2027-02-30" : get(name)).checkIn).toBe("");
    expect(validStayDates(stay,"2027-01-19")).toBe(true);
    expect(validStayDates(stay,"2027-01-20")).toBe(false);
    expect(validStayDates({...stay,checkOut:"2028-01-21"},"2027-01-19")).toBe(false);
    expect(accommodationDate(new Date("2027-01-19T03:00:00Z"))).toBe("2027-01-18");
  });
});

describe("fecha legible sin convertir el día de La Habana", () => {
  it("resume una estancia y conserva el año en cambios de mes/año", () => {
    expect(stayRangeLabel("2027-01-19", "2027-01-22")).toBe("19–22 ene 2027");
    expect(stayRangeLabel("2027-12-31", "2028-01-02")).toMatch(/2027.*2028/);
    expect(stayRangeLabel("2027-01-19", "")).toMatch(/^Entrada:.*19/);
    expect(stayRangeLabel("", "")).toBe("");
  });
});

describe("fecha del itinerario en Cuba", () => {
  it("permite la misma noche cubana aunque en UTC ya sea mañana", () => {
    const evening = accommodationDate(new Date("2026-12-19T02:30:00Z"));
    expect(evening).toBe("2026-12-18");
    expect(validItineraryDate("2026-12-18", evening)).toBe(true);
    expect(validItineraryDate("2026-12-17", evening)).toBe(false);
  });

  it("cambia al nuevo día de Cuba, no al del navegador, y rechaza fechas inexistentes", () => {
    const before = accommodationDate(new Date("2026-12-19T04:59:59Z"));
    const after = accommodationDate(new Date("2026-12-19T05:00:01Z"));
    expect(validItineraryDate("2026-12-18", before)).toBe(true);
    expect(validItineraryDate("2026-12-18", after)).toBe(false);
    expect(validItineraryDate("2026-12-19", after)).toBe(true);
    expect(validItineraryDate("2027-02-30", after)).toBe(false);
    expect(validItineraryDate("", after)).toBe(false);
  });
});
