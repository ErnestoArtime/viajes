import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { checkmarkCircleOutline, lockClosedOutline } from 'ionicons/icons';
import { QuoteRequestRejected, QuoteRequestRepository, type QuoteRequestDraft } from '../../core/services/quote-request.repository';
import { canSubmitQuoteRequest } from '../../core/utils/quote-request.validation';
import { TravelStore } from '../../core/services/travel-store.service';
import { TenantProductService } from '@viajes/tenant-config';
import { AuthService } from '../../core/services/auth.service';
import { accommodationDate, count, isAccommodation, validStayDates } from '../../core/utils/stay-criteria';

@Component({ selector: 'viajes-checkout', standalone: true, imports: [FormsModule, RouterLink, IonButton, IonContent, IonIcon], templateUrl: './checkout.component.html', styleUrl: './checkout.component.scss', changeDetection: ChangeDetectionStrategy.OnPush })
export class CheckoutComponent {
  protected readonly travelStore = inject(TravelStore);
  protected readonly product = inject(TenantProductService);
  private readonly auth = inject(AuthService);
  private readonly quoteRequests = inject(QuoteRequestRepository);
  private readonly originalStay = this.travelStore.cartStay().stay;
  protected readonly hasAccommodation = computed(() => this.travelStore.accommodationItems().length > 0);
  protected readonly stayConflict = computed(() => this.travelStore.cartStay().conflict);
  protected readonly priceUnits = { night: "noche", person: "persona", group: "grupo", vehicle: "vehículo" };
  private readonly unresolvedDraft = signal<QuoteRequestDraft | null>(null);
  protected readonly retryOriginal = computed(() => this.unresolvedDraft() !== null);
  protected readonly confirmation = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly minDate = accommodationDate();
  protected readonly contactName = signal(this.auth.profile()?.fullName || '');
  protected readonly contactEmail = signal(this.auth.profile()?.email || '');
  protected readonly contactPhone = signal('');
  protected readonly notes = signal('');
  protected readonly checkIn = signal(this.hasAccommodation() ? this.originalStay.checkIn : this.minDate);
  protected readonly checkOut = signal(this.hasAccommodation() ? this.originalStay.checkOut : accommodationDate(new Date(Date.now() + 86_400_000)));
  protected readonly guests = signal(this.originalStay.guests);
  protected readonly rooms = signal(this.originalStay.rooms);
  protected readonly hasCart = computed(() => this.travelStore.cart().length > 0);
  private idempotencySequence = 0;
  private readonly idempotencyKey = signal(this.createIdempotencyKey());
  protected readonly stay = computed(() => ({
    checkIn: this.checkIn(), checkOut: this.checkOut(), guests: this.guests(), rooms: this.rooms(),
  }));
  protected readonly validDates = computed(() => validStayDates(this.stay(), this.minDate));
  private accommodationQuantity(category: string, current: number): number {
    return isAccommodation(category) ? this.rooms() : current;
  }
  protected readonly canSubmit = computed(() => this.product.sellingEnabled() && (
    this.retryOriginal() || (!this.stayConflict() && this.validDates() && canSubmitQuoteRequest(
      this.travelStore.cart().map((item) => ({
        checkIn: this.checkIn(), checkOut: this.checkOut(), guests: this.guests(),
        capacity: item.listing.capacity * this.accommodationQuantity(item.listing.category, item.quantity),
      })),
      this.contactName(), this.contactEmail(), this.minDate,
    ))
  ));
  constructor() { addIcons({ checkmarkCircleOutline, lockClosedOutline }); }
  protected async confirm(): Promise<void> {
    if (!this.canSubmit() || this.submitting()) return;
    const pending = this.unresolvedDraft();
    const draft = pending ?? {
      checkIn: this.checkIn(),
      checkOut: this.checkOut(),
      adults: this.guests(),
      children: 0,
      rooms: this.rooms(),
      contactName: this.contactName().trim(),
      contactEmail: this.contactEmail().trim(),
      contactPhone: this.contactPhone().trim() || undefined,
      notes: this.notes().trim() || undefined,
      items: this.travelStore.cart().map((item) => ({
        listingId: item.listingId,
        quantity: this.accommodationQuantity(item.listing.category, item.quantity),
      })),
    };
    if (!pending && this.hasAccommodation()) this.travelStore.applyAccommodationStay(this.stay());
    this.unresolvedDraft.set(draft);
    this.submitting.set(true);
    this.error.set(null);
    try {
      const submitted = await this.quoteRequests.submit(draft, this.idempotencyKey());
      this.unresolvedDraft.set(null);
      this.travelStore.clearCart();
      this.confirmation.set(submitted.reference);
      this.idempotencyKey.set(this.createIdempotencyKey());
    } catch (error) {
      if (!pending && error instanceof QuoteRequestRejected) {
        this.unresolvedDraft.set(null);
        this.error.set(error.message);
      } else {
        this.error.set('No pudimos confirmar si llegó. Reintenta la misma solicitud para recuperar su referencia si ya fue recibida.');
      }
    } finally {
      this.submitting.set(false);
    }
  }
  protected updateGuests(value: number): void { this.guests.set(count(value, Number.MAX_SAFE_INTEGER)); }
  protected updateRooms(value: number): void { this.rooms.set(count(value)); }
  protected applyStay(): void {
    if (this.validDates()) this.travelStore.applyAccommodationStay(this.stay());
  }
  private createIdempotencyKey(): string {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (uuid) return uuid;

    const suffix = (Date.now() + this.idempotencySequence++).toString(16).padStart(12, '0').slice(-12);
    return `00000000-0000-4000-8000-${suffix}`;
  }
}
