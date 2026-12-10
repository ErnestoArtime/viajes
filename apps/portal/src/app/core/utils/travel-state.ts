import { readStay, type StayCriteria } from "./stay-criteria";

export interface CartItem {
  listingId: string;
  quantity: number;
  addedAt: string;
  stay?: StayCriteria;
}

export interface ItineraryItem {
  id: string;
  listingId: string;
  date: string;
  note?: string;
}

export interface TravelState {
  favorites: string[];
  cart: CartItem[];
  itinerary: ItineraryItem[];
}

export const emptyTravelState = (): TravelState => ({
  favorites: [],
  cart: [],
  itinerary: [],
});

export function normalizeTravelState(
  value: unknown,
  validListingIds: ReadonlySet<string>,
): TravelState {
  if (!isRecord(value)) return emptyTravelState();

  const favorites = uniqueStrings(value["favorites"]).filter((id) =>
    validListingIds.has(id),
  );
  const cart = Array.isArray(value["cart"])
    ? value["cart"].flatMap((item) => normalizeCartItem(item, validListingIds))
    : [];
  const itinerary = Array.isArray(value["itinerary"])
    ? value["itinerary"].flatMap((item) =>
        normalizeItineraryItem(item, validListingIds),
      )
    : [];

  return {
    favorites,
    cart: deduplicate(cart, (item) => item.listingId),
    itinerary: deduplicate(itinerary, (item) => item.id),
  };
}

function normalizeCartItem(
  value: unknown,
  validListingIds: ReadonlySet<string>,
): CartItem[] {
  if (
    !isRecord(value) ||
    typeof value["listingId"] !== "string" ||
    !validListingIds.has(value["listingId"])
  )
    return [];
  const quantity = Number(value["quantity"]);
  if (!Number.isFinite(quantity) || quantity < 1) return [];
  return [
    {
      listingId: value["listingId"],
      quantity: Math.min(99, Math.floor(quantity)),
      ...(isRecord(value["stay"])
        ? { stay: { ...readStay((name) => (value["stay"] as Record<string, unknown>)[name]), rooms: Math.min(99, Math.floor(quantity)) } }
        : {}),
      addedAt:
        typeof value["addedAt"] === "string"
          ? value["addedAt"]
          : new Date(0).toISOString(),
    },
  ];
}

function normalizeItineraryItem(
  value: unknown,
  validListingIds: ReadonlySet<string>,
): ItineraryItem[] {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    typeof value["listingId"] !== "string" ||
    !validListingIds.has(value["listingId"])
  )
    return [];
  if (
    typeof value["date"] !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value["date"])
  )
    return [];
  return [
    {
      id: value["id"],
      listingId: value["listingId"],
      date: value["date"],
      ...(typeof value["note"] === "string" && value["note"].trim()
        ? { note: value["note"].trim() }
        : {}),
    },
  ];
}

function uniqueStrings(value: unknown): string[] {
  return Array.isArray(value)
    ? [
        ...new Set(
          value.filter((item): item is string => typeof item === "string"),
        ),
      ]
    : [];
}

function deduplicate<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const value = key(item);
    if (seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
