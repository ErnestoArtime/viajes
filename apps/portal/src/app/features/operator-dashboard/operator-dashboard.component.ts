import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { IonContent } from "@ionic/angular/standalone";
import { getSupabaseClient } from "@viajes/supabase-adapter";
import { TenantProductService } from "@viajes/tenant-config";
import { productError } from "../../core/utils/product-error";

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
  arrivals: Array<{
    reference: string;
    contact_name: string;
    check_in: string;
    check_out: string;
  }>;
}
@Component({
  selector: "viajes-operator-dashboard",
  standalone: true,
  imports: [RouterLink, IonContent],
  templateUrl: "./operator-dashboard.component.html",
  styleUrl: "../../shared/operations.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OperatorDashboardComponent {
  protected readonly product = inject(TenantProductService);
  protected readonly data = signal<Dashboard | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(false);
  constructor() {
    void this.load();
  }
  protected async load(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const { data, error } =
        await getSupabaseClient()!.rpc("agency_dashboard");
      if (error) throw error;
      this.data.set(data);
    } catch (error) {
      this.error.set(productError(error));
    } finally {
      this.loading.set(false);
    }
  }
}
