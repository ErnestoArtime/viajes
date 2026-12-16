import {
  ChangeDetectionStrategy,
  Component,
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
import { arrivalReference, bookingLedger } from "../../core/utils/booking-ledger";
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
  protected paymentAmount = 0;
  protected paymentMethod = "transfer";
  protected paymentReference = "";
  protected readonly cancelId = signal<string | null>(null);
  protected cancelReason = "";
  protected readonly selectedVoucher = signal<OperatorQuoteRequest | null>(
    null,
  );
  protected readonly advanced = computed(() =>
    this.product.config().enabledModules.includes("analytics"),
  );
  ionViewWillEnter(): void {
    const reference = this.traveler ? "" : arrivalReference(this.route.snapshot.queryParamMap.get("ref"));
    if (reference !== this.lastReference || (reference && reference !== this.search)) {
      this.search = reference;
      this.status = "all";
      this.page.set(0);
      this.lastReference = reference;
    }
    void this.load();
  }
  protected async load(reset = false): Promise<void> {
    const revision = ++this.loadRevision;
    if (reset) this.page.set(0);
    this.loading.set(true);
    this.error.set(null);
    this.requests.set([]);
    try {
      const result = await this.repository.list(
        this.traveler,
        this.page(),
        this.status,
        this.search,
      );
      if (revision !== this.loadRevision) return;
      this.requests.set(result.items);
      this.total.set(result.count);
    } catch (error) {
      if (revision === this.loadRevision) this.error.set(productError(error));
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
    await this.action(async () => {
      await this.repository.transition(request.id, status, note);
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
    return !request.quote || new Date(request.quote.expires_at) <= new Date();
  }
  protected paid(request: OperatorQuoteRequest): number {
    return bookingLedger(request.quote?.amount ?? 0, request.payments).paid;
  }
  protected outstanding(request: OperatorQuoteRequest): number {
    return bookingLedger(request.quote?.amount ?? 0, request.payments).outstanding;
  }
  protected openPayment(request: OperatorQuoteRequest): void {
    this.paymentId.set(request.id);
    this.paymentAmount = this.outstanding(request);
    this.paymentReference = "";
    this.paymentMethod = "transfer";
  }
  protected async recordPayment(request: OperatorQuoteRequest): Promise<void> {
    await this.action(async () => {
      await this.repository.recordPayment(
        request.id,
        this.paymentAmount,
        this.paymentMethod,
        this.paymentReference.trim(),
      );
      this.paymentId.set(null);
      await this.load();
    }, "Cobro manual registrado.");
  }
  protected voucher(request: OperatorQuoteRequest): void {
    this.selectedVoucher.set(request);
  }
  protected async reopen(request: OperatorQuoteRequest): Promise<void> {
    await this.action(async () => {
      await this.repository.reopenQuote(request.id);
      await this.load();
    }, "La cotización anterior se ha archivado. Puedes preparar una nueva.");
  }
  protected downloadVoucher(request: OperatorQuoteRequest): void {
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
    if (this.busy()) return;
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
