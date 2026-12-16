import { TravelImageDirective } from "../../shared/travel-image.directive";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { IonButton, IonContent, IonIcon } from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import {
  heart,
  heartOutline,
  locationOutline,
  refreshOutline,
  searchOutline,
  star,
} from "ionicons/icons";
import { ListingCategory } from "@viajes/domain";
import { CatalogService } from "../../core/services/catalog.service";
import { TravelStore } from "../../core/services/travel-store.service";
import { accommodationDate, count, readStay, stayRangeLabel, validStayDates } from "../../core/utils/stay-criteria";
import { matchesCatalogFilter } from "../../core/utils/catalog-filter";

type SearchCategory = ListingCategory | "all";
const categoryLabels: Record<SearchCategory, string> = {
  all: "Todo",
  hotel: "Hoteles",
  hostal: "Hostales",
  villa: "Villas",
  experience: "Experiencias",
  transport: "Traslados",
};

@Component({
  selector: "viajes-search",
  standalone: true,
  imports: [
    TravelImageDirective,
    FormsModule,
    RouterLink,
    IonButton,
    IonContent,
    IonIcon,
  ],
  templateUrl: "./search.component.html",
  styleUrl: "./search.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchComponent {
  protected readonly showStayFields = signal(false);
  protected readonly stayLabel = computed(() => stayRangeLabel(this.checkIn(), this.checkOut()));
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly travelStore = inject(TravelStore);
  protected readonly catalog = inject(CatalogService);
  protected readonly catalogType = this.route.snapshot.data["catalogType"] as
    ListingCategory | undefined;
  protected readonly heading =
    this.catalogType === "experience"
      ? "Experiencias en Cuba"
      : this.catalogType === "transport"
        ? "Traslados en Cuba"
        : "Alojamientos en Cuba";
  private readonly availabilityRefresh = signal(0);
  protected retryResults(): void {
    if (this.catalog.error()) void this.catalog.load();
    this.availabilityRefresh.update(value => value + 1);
  }
  protected readonly availabilityIds = signal<Set<string> | null>(null);
  protected readonly checkingAvailability = signal(false);
  protected readonly availabilityError = signal<string | null>(null);
  protected readonly categoryLabels = categoryLabels;
  protected readonly priceUnits = {
    night: "noche",
    person: "persona",
    group: "grupo",
    vehicle: "vehículo",
  };
  protected readonly categories: SearchCategory[] = [
    "all",
    "hotel",
    "hostal",
    "villa",
  ];
  private readonly initialStay = readStay((name) => this.route.snapshot.queryParamMap.get(name));
  protected readonly minDate = accommodationDate();
  protected readonly offerQueryParams = computed(() => ({
    agencia: this.route.snapshot.queryParamMap.get("agencia"),
    destination: this.query().trim() || null,
    guests: this.guests() > 1 ? this.guests() : null,
    rooms: this.rooms() > 1 ? this.rooms() : null,
    checkIn: this.checkIn() || null,
    checkOut: this.checkOut() || null,
    category: this.selectedCategory() === "all" ? null : this.selectedCategory(),
  }));
  protected readonly query = signal(
    this.route.snapshot.queryParamMap.get("destination")?.trim() ?? "",
  );
  protected readonly guests = signal(this.initialStay.guests);
  protected readonly rooms = signal(this.initialStay.rooms);
  protected readonly checkIn = signal(this.initialStay.checkIn);
  protected readonly checkOut = signal(this.initialStay.checkOut);
  protected readonly selectedCategory = signal<SearchCategory>(
    this.readCategoryQueryParam(),
  );
  protected readonly dateRangeError = computed(() =>
    Boolean(this.checkIn() && this.checkOut() &&
      !validStayDates({ checkIn: this.checkIn(), checkOut: this.checkOut() }, this.minDate)),
  );
  protected readonly hasActiveFilters = computed(() =>
    Boolean(
      this.query().trim() ||
      this.guests() > 1 ||
      this.rooms() > 1 ||
      this.checkIn() ||
      this.checkOut() ||
      this.selectedCategory() !== "all",
    ),
  );
  protected readonly listings = computed(() => {
    if (this.dateRangeError()) {
      return [];
    }
    return this.catalog
      .listings()
      .filter(
        (listing) =>
          (!this.catalogType
            ? ["hotel", "hostal", "villa"].includes(listing.category)
            : listing.category === this.catalogType) &&
          matchesCatalogFilter(listing, {
            category: this.catalogType ?? this.selectedCategory(),
            province: "Todas",
            guests: Math.ceil(this.guests() / this.rooms()),
            searchTerm: this.query(),
          }) &&
          (!this.availabilityIds() || this.availabilityIds()!.has(listing.id)),
      );
  });
  protected readonly resultsSummary = computed(() => {
    if (this.catalog.error()) return this.catalog.error()!;
    if (this.checkingAvailability()) return "Comprobando disponibilidad…";
    if (this.availabilityError()) return this.availabilityError()!;
    if (this.dateRangeError()) return "Revisa las fechas para ver resultados.";
    const count = this.listings().length;
    return count === 1
      ? "1 opción encontrada"
      : `${count} opciones encontradas`;
  });
  constructor() {
    addIcons({
      heart,
      heartOutline,
      locationOutline,
      refreshOutline,
      searchOutline,
      star,
    });
    effect((onCleanup) => {
      this.availabilityRefresh();
      const start = this.checkIn(),
        end = this.checkOut(),
        guests = this.guests(),
        quantity = this.rooms();
      let cancelled = false;
      this.availabilityIds.set(null);
      this.availabilityError.set(null);
      this.checkingAvailability.set(
        Boolean(start && end && !this.dateRangeError()),
      );
      const timer = setTimeout(() => {
        if (!validStayDates({ checkIn: start, checkOut: end }, this.minDate)) return;
        void this.catalog
          .availableIds(start, end, guests, quantity)
          .then((ids) => {
            if (!cancelled) this.availabilityIds.set(new Set(ids));
          })
          .catch(() => {
            if (!cancelled) {
              this.availabilityIds.set(new Set());
              this.availabilityError.set(
                "No se pudo comprobar la disponibilidad. Inténtalo de nuevo.",
              );
            }
          })
          .finally(() => {
            if (!cancelled) this.checkingAvailability.set(false);
          });
      }, 300);
      onCleanup(() => {
        cancelled = true;
        clearTimeout(timer);
      });
    });
  }
  protected selectCategory(category: SearchCategory): void {
    this.selectedCategory.set(category);
    this.syncQueryParams();
  }
  protected updateQuery(value: string): void {
    this.query.set(value);
    this.syncQueryParams();
  }
  protected updateGuests(value: number): void {
    this.guests.set(count(value, Number.MAX_SAFE_INTEGER));
    this.syncQueryParams();
  }
  protected updateRooms(value: number): void {
    this.rooms.set(count(value));
    this.syncQueryParams();
  }
  protected updateCheckIn(value: string): void {
    this.checkIn.set(value);
    this.syncQueryParams();
  }
  protected updateCheckOut(value: string): void {
    this.checkOut.set(value);
    this.syncQueryParams();
  }
  protected resetFilters(): void {
    this.query.set("");
    this.guests.set(1);
    this.rooms.set(1);
    this.checkIn.set("");
    this.checkOut.set("");
    this.selectedCategory.set("all");
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { agencia: this.route.snapshot.queryParamMap.get("agencia") },
      queryParamsHandling: "replace",
      replaceUrl: true,
    });
  }

  private syncQueryParams(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: this.offerQueryParams(),
      queryParamsHandling: "merge",
      replaceUrl: true,
    });
  }

  private readCategoryQueryParam(): SearchCategory {
    const category = this.route.snapshot.queryParamMap.get("category");
    return category && Object.hasOwn(categoryLabels, category)
      ? (category as SearchCategory)
      : "all";
  }
}
