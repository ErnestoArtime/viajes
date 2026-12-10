import { describe, expect, it } from "vitest";
import { normalizeTravelState } from "./travel-state";

const listingIds = new Set(["hotel-1", "villa-1"]);

describe("normalizeTravelState", () => {
  it("returns an empty state for invalid persisted data", () => {
    expect(normalizeTravelState("broken", listingIds)).toEqual({
      favorites: [],
      cart: [],
      itinerary: [],
    });
  });

  it("keeps known listings and normalizes unsafe quantities", () => {
    const state = normalizeTravelState(
      {
        favorites: ["hotel-1", "missing", "hotel-1"],
        cart: [
          {
            listingId: "hotel-1",
            quantity: 3.8,
            addedAt: "2026-08-20T10:00:00.000Z",
          },
          { listingId: "villa-1", quantity: 500 },
          { listingId: "missing", quantity: 1 },
        ],
        itinerary: [{ id: "trip-1", listingId: "villa-1", date: "2026-09-01" }],
      },
      listingIds,
    );

    expect(state.favorites).toEqual(["hotel-1"]);
    expect(
      state.cart.map(({ listingId, quantity }) => ({ listingId, quantity })),
    ).toEqual([
      { listingId: "hotel-1", quantity: 3 },
      { listingId: "villa-1", quantity: 99 },
    ]);
    expect(state.itinerary).toHaveLength(1);
  });

  it("drops malformed and duplicate itinerary entries", () => {
    const state = normalizeTravelState(
      {
        itinerary: [
          { id: "trip-1", listingId: "hotel-1", date: "not-a-date" },
          { id: "trip-2", listingId: "hotel-1", date: "2026-09-02" },
          { id: "trip-2", listingId: "villa-1", date: "2026-09-03" },
        ],
      },
      listingIds,
    );

    expect(state.itinerary).toEqual([
      { id: "trip-2", listingId: "hotel-1", date: "2026-09-02" },
    ]);
  });
});
