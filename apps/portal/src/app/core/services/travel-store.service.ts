import {
  Injectable,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from "@angular/core";
import { isPlatformBrowser } from "@angular/common";
import { TravelListing } from "@viajes/domain";
import { TenantProductService } from "@viajes/tenant-config";
import { combineStays, isAccommodation, sameStay, type StayCriteria } from "../utils/stay-criteria";
import { CatalogService } from "./catalog.service";
import {
  CartItem,
  ItineraryItem,
  TravelState,
  emptyTravelState,
  normalizeTravelState,
} from "../utils/travel-state";

export type { CartItem, ItineraryItem } from "../utils/travel-state";

@Injectable({ providedIn: "root" })
export class TravelStore {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly catalog = inject(CatalogService);
  private readonly product = inject(TenantProductService);
  private readonly storageKey = `viajes:traveler:${this.product.config().tenantId}`;
  private readonly validListingIds = computed(
    () => new Set(this.catalog.listings().map((item) => item.id)),
  );
  private itinerarySequence = 0;
  private readonly state = signal<TravelState>(this.load());
  readonly favorites = computed(() =>
    this.catalog
      .listings()
      .filter((listing) => this.state().favorites.includes(listing.id)),
  );
  readonly cart = computed(() =>
    this.state()
      .cart.map((item) => ({
        ...item,
        listing: this.catalog
          .listings()
          .find((listing) => listing.id === item.listingId),
      }))
      .filter((item): item is CartItem & { listing: TravelListing } =>
        Boolean(item.listing),
      ),
  );
  readonly itinerary = computed(() =>
    this.state()
      .itinerary.map((item) => ({
        ...item,
        listing: this.catalog
          .listings()
          .find((listing) => listing.id === item.listingId),
      }))
      .filter((item): item is ItineraryItem & { listing: TravelListing } =>
        Boolean(item.listing),
      )
      .sort((a, b) => a.date.localeCompare(b.date)),
  );
  readonly cartCount = computed(() =>
    this.cart().reduce((total, item) => total + item.quantity, 0),
  );
  readonly accommodationItems = computed(() => this.cart().filter((item) => isAccommodation(item.listing.category)));
  readonly cartStay = computed(() => {
    const items = this.accommodationItems();
    const dates = combineStays(items, items[0]?.quantity ?? 1);
    return {
      ...dates,
      conflict: dates.conflict || items.some((item) => item.quantity !== dates.stay.rooms),
    };
  });
  readonly cartTotals = computed(() =>
    Object.entries(
      this.cart().reduce<Record<string, number>>((totals, item) => {
        totals[item.listing.currency] =
          (totals[item.listing.currency] ?? 0) +
          item.listing.nightlyPrice * item.quantity;
        return totals;
      }, {}),
    ).map(([currency, amount]) => ({ currency, amount })),
  );
  readonly cartTotal = computed(() =>
    this.cart().reduce(
      (total, item) => total + item.listing.nightlyPrice * item.quantity,
      0,
    ),
  );

  isFavorite(listingId: string): boolean {
    return this.state().favorites.includes(listingId);
  }
  toggleFavorite(listingId: string): void {
    if (!this.validListingIds().has(listingId)) return;
    const favorites = this.isFavorite(listingId)
      ? this.state().favorites.filter((id) => id !== listingId)
      : [...this.state().favorites, listingId];
    this.commit({ ...this.state(), favorites });
  }
  addToCart(listingId: string): void {
    if (!this.validListingIds().has(listingId)) return;
    const existing = this.state().cart.find(
      (item) => item.listingId === listingId,
    );
    const cart = existing
      ? this.state().cart.map((item) =>
          item.listingId === listingId
            ? { ...item, quantity: Math.min(99, item.quantity + 1) }
            : item,
        )
      : [
          ...this.state().cart,
          { listingId, quantity: 1, addedAt: new Date().toISOString() },
        ];
    this.commit({ ...this.state(), cart });
  }
  requestAccommodation(listingId: string, stay?: StayCriteria): boolean {
    if (!this.validListingIds().has(listingId)) return false;
    const state = this.state();
    const existing = state.cart.find((item) => item.listingId === listingId);
    if (existing && !stay) return true;
    if (existing && stay && (existing.quantity !== stay.rooms || (existing.stay && !sameStay(existing.stay, stay)))) return false;
    if (existing?.stay) return true;
    const cart = existing
      ? state.cart.map((item) => item.listingId === listingId ? { ...item, stay } : item)
      : [...state.cart, { listingId, stay, quantity: stay?.rooms ?? 1, addedAt: new Date().toISOString() }];
    this.commit({ ...state, cart });
    return true;
  }
  applyAccommodationStay(stay: StayCriteria): void {
    const state = this.state();
    const ids = new Set(this.accommodationItems().map((item) => item.listingId));
    this.commit({ ...state, cart: state.cart.map((item) => ids.has(item.listingId) ? { ...item, quantity: stay.rooms, stay } : item) });
  }
  updateQuantity(listingId: string, quantity: number): void {
    const normalized = Number.isFinite(quantity)
      ? Math.min(99, Math.floor(quantity))
      : 0;
    const cart =
      normalized < 1
        ? this.state().cart.filter((item) => item.listingId !== listingId)
        : this.state().cart.map((item) =>
            item.listingId === listingId
              ? { ...item, quantity: normalized, ...(item.stay ? { stay: { ...item.stay, rooms: normalized } } : {}) }
              : item,
          );
    this.commit({ ...this.state(), cart });
  }
  addToItinerary(listingId: string, date: string): boolean {
    if (
      !this.validListingIds().has(listingId) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date < new Date().toISOString().slice(0, 10) ||
      this.state().itinerary.some(
        (item) => item.listingId === listingId && item.date === date,
      )
    )
      return false;
    this.commit({
      ...this.state(),
      itinerary: [
        ...this.state().itinerary,
        { id: this.createId(), listingId, date },
      ],
    });
    return true;
  }
  removeItineraryItem(id: string): void {
    this.commit({
      ...this.state(),
      itinerary: this.state().itinerary.filter((item) => item.id !== id),
    });
  }
  clearCart(): void {
    this.commit({ ...this.state(), cart: [] });
  }

  private commit(next: TravelState): void {
    this.state.set(next);
    if (!this.isBrowser) return;
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(next));
    } catch {
      /* The in-memory journey remains usable when storage is unavailable. */
    }
  }
  private load(): TravelState {
    if (!this.isBrowser) return emptyTravelState();
    try {
      const stored = localStorage.getItem(this.storageKey);
      return stored
        ? normalizeTravelState(JSON.parse(stored), this.validListingIds())
        : emptyTravelState();
    } catch {
      return emptyTravelState();
    }
  }
  private createId(): string {
    return (
      globalThis.crypto?.randomUUID?.() ??
      `${Date.now()}-${this.itinerarySequence++}`
    );
  }
}
