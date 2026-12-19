import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  computed,
  inject,
  signal,
} from "@angular/core";
import { DatePipe } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { IonContent } from "@ionic/angular/standalone";
import { TenantProductService } from "@viajes/tenant-config";
import {
  OperatorQuoteRequest,
  OperatorRequestsRepository,
  QuoteRequestStatus,
  requestStatusLabels,
} from "../../core/services/operator-requests.repository";
import { receiptSnapshot, sameReceiptSnapshot } from "../../core/utils/receipt-draft";
import { arrivalReference, bookingLedger } from "../../core/utils/booking-ledger";
import { nextQuoteDelay, quoteIsExpired } from "../../core/utils/quote-clock";
import { quoteDeadline, quoteDeadlineFromHavanaInput } from "../../core/utils/operation-window";
import { canCompleteStay } from "../../core/utils/stay-completion";
import { productError } from "../../core/utils/product-error";
import { csvCell, downloadFile, escapeHtml } from "../../core/utils/download";

@Component({
  selector: "viajes-operator-requests",
  standalone: true,
  imports: [FormsModule, RouterLink, IonContent, DatePipe],
  templateUrl: "./operator-requests.component.html",
  styleUrl: "../../shared/operations.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OperatorRequestsComponent {
  private readonly repository = inject(OperatorRequestsRepository);
  protected readonly product = inject(TenantProductService);
  private readonly route = inject(ActivatedRoute);
  protected readonly traveler = Boolean(this.route.snapshot.data["traveler"]);
  private loadRevision = 0;
  private loadedCriteria: string | null = null;
  private visible = false;
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly currentTime = signal(Date.now());
  protected readonly readError = signal<string | null>(null);
  protected readonly rowsBlocked = computed(() => this.loading() || Boolean(this.readError()));
  private lastReference: string | null = null;
  protected readonly requests = signal<OperatorQuoteRequest[]>([]);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly statusLabels = requestStatusLabels;
  protected readonly canCompleteStay = canCompleteStay;
  protected readonly statuses = Object.keys(
    requestStatusLabels,
  ) as QuoteRequestStatus[];
  protected readonly page = signal(0);
  protected readonly total = signal(0);
  protected status = "all";
  protected search = "";
  protected readonly quoteRequestId = signal<string | null>(null);
  protected quoteAmount = 0;
  protected quoteCurrency: "USD" | "CUP" | "EUR" = "USD";
  protected quoteExpires = "";
  protected readonly quoteDeadline = quoteDeadline;
  protected quoteConditions = "";
  protected quoteDeposit = 0;
  protected quoteCommission = 0;
  protected readonly paymentId = signal<string | null>(null);
  private openedReceipt: ReturnType<typeof receiptSnapshot> = null;
  protected readonly canOpenPayment = receiptSnapshot;
  protected paymentAmount = 0;
  protected paymentMethod = "transfer";
  protected paymentReference = "";
  protected readonly cancelId = signal<string | null>(null);
  protected cancelReason = "";
  private readonly voucherId = signal<string | null>(null);
  protected readonly selectedVoucher = computed(() => {
    if (this.rowsBlocked()) return null;
    const row = this.requests().find((request) => request.id === this.voucherId());
    return row && ["confirmed", "completed"].includes(row.status) ? row : null;
  });
  protected closeVoucher(): void {
    this.voucherId.set(null);
  }
  protected readonly advanced = computed(() =>
    this.product.config().enabledModules.includes("analytics"),
  );
  constructor() {
    inject(DestroyRef).onDestroy(() => this.ionViewWillLeave());
  }
  ionViewWillEnter(): void {
    this.visible = true;
    this.syncQuoteClock();
    const reference = this.traveler ? "" : arrivalReference(this.route.snapshot.queryParamMap.get("ref"));
    if (reference !== this.lastReference || (reference && reference !== this.search)) {
      this.search = reference;
      this.status = "all";
      this.page.set(0);
      this.lastReference = reference;
    }
    void this.load();
  }
  ionViewWillLeave(): void {
    this.visible = false;
    clearTimeout(this.expiryTimer);
    this.closeVoucher();
  }
  @HostListener("document:visibilitychange")
  protected onVisibilityChange(): void {
    this.syncQuoteClock();
  }
  private syncQuoteClock(): void {
    clearTimeout(this.expiryTimer);
    if (!this.visible || document.hidden) return;
    const now = Date.now();
    this.currentTime.set(now);
    const delay = nextQuoteDelay(this.requests(), now);
    if (delay !== null) this.expiryTimer = setTimeout(() => this.syncQuoteClock(), delay);
  }
  protected async load(reset = false): Promise<void> {
    const revision = ++this.loadRevision;
    if (reset) this.page.set(0);
    this.loading.set(true);
    if (!this.busy()) this.error.set(null);
    const page = this.page();
    const status = this.status;
    const search = this.search;
    const criteria = JSON.stringify([page, status, search]);
    // Only retain rows for this same page and filter; never relabel another result set.
    if (this.loadedCriteria !== criteria) {
      this.loadedCriteria = null;
      this.requests.set([]);
      this.total.set(0);
      this.syncQuoteClock();
      this.closeVoucher();
      this.quoteRequestId.set(null);
      this.paymentId.set(null);
      this.cancelId.set(null);
    }
    try {
      const result = await this.repository.list(this.traveler, page, status, search);
      if (revision !== this.loadRevision) return;
      this.requests.set(result.items);
      this.total.set(result.count);
      this.loadedCriteria = criteria;
      this.readError.set(null);
      if (!result.items.some((request) =>
        request.id === this.voucherId() && ["confirmed", "completed"].includes(request.status)
      )) this.closeVoucher();
      this.syncQuoteClock();
    } catch (error) {
      if (revision === this.loadRevision) this.readError.set(productError(error));
    } finally {
      if (revision === this.loadRevision) this.loading.set(false);
    }
  }
  protected async changePage(delta: number): Promise<void> {
    if (this.loading()) return;
    this.page.update((page) => Math.max(0, page + delta));
    await this.load();
  }
  protected async transition(
    request: OperatorQuoteRequest,
    status: QuoteRequestStatus,
    note?: string,
  ): Promise<void> {
    if (status === "accepted" && quoteIsExpired(request.quote?.expires_at, Date.now())) {
      this.syncQuoteClock();
      return;
    }
    await this.action(async () => {
      try {
        await this.repository.transition(request.id, status, note);
      } catch (error) {
        if (status === "accepted") await this.load();
        throw error;
      }
      this.cancelId.set(null);
      await this.load();
    }, "Estado actualizado.");
  }
  protected prepareQuote(request: OperatorQuoteRequest): void {
    this.quoteRequestId.set(request.id);
    this.quoteAmount = 0;
    this.quoteDeposit = 0;
    this.quoteCommission = 0;
    this.quoteCurrency = "USD";
    this.quoteExpires = "";
    this.quoteConditions = "";
    this.error.set(null);
  }
  protected async createQuote(request: OperatorQuoteRequest): Promise<void> {
    const expires = quoteDeadlineFromHavanaInput(this.quoteExpires);
    if (!expires || expires <= new Date()) {
      this.error.set("Indica una fecha y hora futura válida en La Habana. Si coincide con un cambio de hora, selecciona otra.");
      return;
    }
    if (!Number.isFinite(this.quoteAmount) || this.quoteAmount <= 0) {
      this.error.set("Indica un importe positivo.");
      return;
    }
    await this.action(async () => {
      await this.repository.createQuote(request.id, {
        amount: this.quoteAmount,
        currency: this.quoteCurrency,
        expiresAt: expires.toISOString(),
        conditions: this.quoteConditions,
        deposit: this.quoteDeposit,
        commission: this.quoteCommission,
      });
      this.quoteRequestId.set(null);
      await this.load();
    }, "Cotización disponible en Mis solicitudes del viajero.");
  }
  protected expired(request: OperatorQuoteRequest): boolean {
    return quoteIsExpired(request.quote?.expires_at, this.currentTime());
  }
  protected paid(request: OperatorQuoteRequest): number {
    return bookingLedger(request.quote?.amount ?? 0, request.payments).paid;
  }
  protected outstanding(request: OperatorQuoteRequest): number {
    return bookingLedger(request.quote?.amount ?? 0, request.payments).outstanding;
  }
  protected receiptIsCurrent(requestId: string): boolean {
    const current = this.requests().find((row) => row.id === requestId);
    return sameReceiptSnapshot(this.openedReceipt, current ? receiptSnapshot(current) : null);
  }
  protected openPayment(request: OperatorQuoteRequest): void {
    if (this.busy() || this.rowsBlocked()) return;
    const current = this.requests().find((row) => row.id === request.id);
    if (!current) return;
    const snapshot = receiptSnapshot(current);
    if (!snapshot) return;
    this.openedReceipt = snapshot;
    this.paymentId.set(current.id);
    this.paymentAmount = snapshot.outstanding;
    this.paymentReference = "";
    this.paymentMethod = "transfer";
  }
  protected async recordPayment(request: OperatorQuoteRequest): Promise<void> {
    if (this.busy() || this.rowsBlocked() || this.paymentId() !== request.id) return;
    if (!this.receiptIsCurrent(request.id)) {
      this.error.set("La reserva, la cotización o el saldo cambió. Revisa el cobro antes de registrarlo.");
      return;
    }
    const amount = this.paymentAmount, reference = this.paymentReference.trim();
    if (!Number.isFinite(amount) || amount < 0.01 || amount > this.openedReceipt!.outstanding || !reference) {
      this.error.set("Revisa el importe y la referencia del cobro.");
      return;
    }
    await this.action(async () => {
      await this.repository.recordPayment(request.id, amount, this.paymentMethod, reference);
      this.paymentId.set(null);
      await this.load();
    }, "Cobro manual registrado.");
  }
  protected voucher(request: OperatorQuoteRequest): void {
    if (!this.rowsBlocked()) this.voucherId.set(request.id);
  }
  protected async reopen(request: OperatorQuoteRequest): Promise<void> {
    await this.action(async () => {
      await this.repository.reopenQuote(request.id);
      await this.load();
    }, "La cotización anterior se ha archivado. Puedes preparar una nueva.");
  }
  protected downloadVoucher(): void {
    const request = this.selectedVoucher();
    if (!request) return;
    const e = escapeHtml;
    const content = `<!doctype html><html lang="es"><meta charset="utf-8"><title>Voucher ${e(request.reference)}</title><style>body{font:16px/1.6 sans-serif;max-width:750px;margin:50px auto;padding:24px;color:#143b40}h1{border-bottom:2px solid;padding-bottom:18px}table{width:100%;border-collapse:collapse}td{padding:12px;border-bottom:1px solid #ddd}pre{white-space:pre-wrap;font:inherit}</style><h1>${e(request.agencyName)} · Voucher</h1><h2>${e(request.reference)}</h2><p>Estado: ${e(requestStatusLabels[request.status])}</p><p>Viajero: ${e(request.contactName)}<br>Entrada: ${e(request.checkIn)} · Salida: ${e(request.checkOut)}<br>${request.adults + request.children} viajeros</p><table>${request.items.map((item) => `<tr><td>${e(item.listing_name || item.listing_id)}</td><td>${item.quantity} unidades</td></tr>`).join("")}</table><h3>Total acordado: ${e(request.quote?.amount)} ${e(request.quote?.currency)}</h3><p>Cobros registrados al emitir: ${this.paid(request)} ${e(request.quote?.currency)}</p><pre>${e(request.quote?.conditions || "")}</pre><p>Contacto agencia: ${e(request.agencyEmail)} ${e(request.agencyPhone)}</p><small>Emitido ${e(new Date().toISOString())}. Verifica el estado actualizado con la agencia. Este voucher no es una factura fiscal ni un comprobante de pago bancario.</small></html>`;
    downloadFile(
      `voucher-${request.reference}.html`,
      content,
      "text/html;charset=utf-8",
    );
  }
  protected exportPage(): void {
    const rows = [
      [
        "Referencia",
        "Estado",
        "Entrada",
        "Salida",
        "Nombre",
        "Correo",
        "Importe",
        "Moneda",
        "Cobros registrados",
      ],
      ...this.requests().map((request) => [
        request.reference,
        requestStatusLabels[request.status],
        request.checkIn,
        request.checkOut,
        request.contactName,
        request.contactEmail,
        request.quote?.amount,
        request.quote?.currency,
        this.paid(request),
      ]),
    ];
    downloadFile(
      "reservas-pagina-" + (this.page() + 1) + ".csv",
      "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n"),
      "text/csv;charset=utf-8",
    );
  }
  private async action(
    work: () => Promise<void>,
    success: string,
  ): Promise<void> {
    if (this.busy() || this.rowsBlocked()) return;
    this.busy.set(true);
    this.error.set(null);
    this.message.set(null);
    try {
      await work();
      this.message.set(success);
    } catch (error) {
      this.error.set(productError(error));
    } finally {
      this.busy.set(false);
    }
  }
}
