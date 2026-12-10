import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { RouterLink } from "@angular/router";
import { IonContent } from "@ionic/angular/standalone";
import { getSupabaseClient } from "@viajes/supabase-adapter";
import { TenantProductService } from "@viajes/tenant-config";
import { productError } from "../../core/utils/product-error";

import {
  OperatorInbox,
  OperatorInboxRepository,
} from "../../core/services/operator-inbox.repository";
import { quoteDeadline } from "../../core/utils/operation-window";

interface Dashboard {
  listings: number;
  published: number;
  pending: number;
  confirmed: number;
  requests: number;
  advanced: boolean;
  statuses: Array<{ status: string; count: number }>;
  revenue: Array<{
    currency: string;
    confirmed_amount: number;
    commission: number;
  }>;
  payments: Array<{ currency: string; received: number }>;
}
@Component({
  selector: "viajes-operator-dashboard",
  standalone: true,
  imports: [RouterLink, IonContent, NgTemplateOutlet],
  templateUrl: "./operator-dashboard.component.html",
  styleUrls: [
    "../../shared/operations.scss",
    "./operator-dashboard.component.scss",
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OperatorDashboardComponent {
  protected readonly product = inject(TenantProductService);
  protected readonly data = signal<Dashboard | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(false);
  private readonly repository = inject(OperatorInboxRepository);
  private revision = 0;
  protected readonly inbox = signal<OperatorInbox | null>(null);
  protected readonly inboxError = signal<string | null>(null);
  protected readonly quoteDeadline = quoteDeadline;

  ionViewWillEnter(): void {
    void this.load();
  }
  protected async load(): Promise<void> {
    const revision = ++this.revision;
    this.loading.set(true);
    this.error.set(null);
    this.inboxError.set(null);
    this.inbox.set(null);
    this.data.set(null);
    const [summary, inbox] = await Promise.allSettled([
      this.summary(),
      this.repository.list(new Date()),
    ]);
    if (revision !== this.revision) return;
    if (summary.status === "fulfilled") this.data.set(summary.value);
    else this.error.set(productError(summary.reason));
    if (inbox.status === "fulfilled") this.inbox.set(inbox.value);
    else this.inboxError.set(productError(inbox.reason));
    this.loading.set(false);
  }

  private async summary(): Promise<Dashboard> {
    const client = getSupabaseClient();
    if (!client)
      throw new Error("No se pudo configurar la conexión de la agencia.");
    const { data, error } = await client.rpc("agency_dashboard");
    if (error) throw error;
    return data;
  }
}
