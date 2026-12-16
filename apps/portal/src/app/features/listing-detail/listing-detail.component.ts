import { TravelImageDirective } from "../../shared/travel-image.directive";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { IonButton, IonContent, IonIcon } from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import {
  arrowBackOutline,
  calendarOutline,
  checkmarkCircleOutline,
  heart,
  heartOutline,
  locationOutline,
  star,
} from "ionicons/icons";
import { toSignal } from "@angular/core/rxjs-interop";
import { CatalogService } from "../../core/services/catalog.service";
import { TenantProductService } from "@viajes/tenant-config";
import { accommodationDate, formatStayDate, isAccommodation, readStay, validStayDates } from "../../core/utils/stay-criteria";
import { TravelStore } from "../../core/services/travel-store.service";

@Component({
  selector: "viajes-listing-detail",
  standalone: true,
  imports: [
    TravelImageDirective,
    FormsModule,
    RouterLink,
    IonButton,
    IonContent,
    IonIcon,
  ],
  templateUrl: "./listing-detail.component.html",
  styleUrl: "./listing-detail.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListingDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  protected readonly stay = computed(() => readStay((name) => this.query().get(name)));
  protected readonly accommodation = computed(() => isAccommodation(this.listing()?.category ?? ""));
  protected readonly hasRequestedStay = computed(() =>
    ["checkIn", "checkOut", "guests", "rooms"].some((name) => this.query().has(name)),
  );
  protected readonly formatStayDate = formatStayDate;
  protected readonly agencyQuery = computed(() => ({ agencia: this.query().get("agencia") }));
  protected readonly catalogQuery = computed(() => {
    const { checkIn, checkOut, guests, rooms } = this.stay();
    return {
      ...this.agencyQuery(), destination: this.query().get("destination"), category: this.query().get("category"),
      checkIn: checkIn || null, checkOut: checkOut || null, guests: guests > 1 ? guests : null, rooms: rooms > 1 ? rooms : null,
    };
  });
  protected readonly pendingConflict = signal(false);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly catalog = inject(CatalogService);
  protected readonly product = inject(TenantProductService);
  protected readonly priceUnits = {
    night: "noche",
    person: "persona",
    group: "grupo",
    vehicle: "vehículo",
  };
  protected readonly travelStore = inject(TravelStore);
  protected readonly listing = computed(() => {
    const id = this.params().get("id");
    return this.catalog
      .listings()
      .find((item) => item.id === id || item.slug === id);
  });
  protected readonly isFavorite = computed(() =>
    this.listing() ? this.travelStore.isFavorite(this.listing()!.id) : false,
  );
  protected readonly isInCart = computed(() =>
    this.listing()
      ? this.travelStore
          .cart()
          .some((entry) => entry.listingId === this.listing()!.id)
      : false,
  );
  protected readonly amenities = computed(() => (this.listing()?.amenities ?? []).filter((amenity) =>
    !this.accommodation() || !/^(?:reserva|confirmacion) instantanea?$/i.test(amenity.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim()),
  ));
  protected readonly minDate = new Date().toISOString().slice(0, 10);
  protected readonly itineraryFeedback = signal<string | null>(null);
  protected itineraryDate = "";
  constructor() {
    addIcons({
      arrowBackOutline,
      calendarOutline,
      checkmarkCircleOutline,
      heart,
      heartOutline,
      locationOutline,
      star,
    });
  }
  protected requestAvailability(listingId: string): void {
    if (!this.product.sellingEnabled()) return;
    const stay = this.stay();
    if ((stay.checkIn && stay.checkOut) && !validStayDates(stay, accommodationDate())) {
      this.pendingConflict.set(true);
      return;
    }
    if (!this.travelStore.requestAccommodation(listingId, this.hasRequestedStay() ? stay : undefined)) {
      this.pendingConflict.set(true);
      return;
    }
    this.pendingConflict.set(false);
    void this.router.navigate(["/viajes"], { queryParams: this.agencyQuery(), queryParamsHandling: "replace" });
  }
  protected addToItinerary(listingId: string): void {
    const added = this.travelStore.addToItinerary(
      listingId,
      this.itineraryDate,
    );
    this.itineraryFeedback.set(
      added ? "Añadido al itinerario." : "Esta fecha ya está en tu itinerario.",
    );
  }
}
