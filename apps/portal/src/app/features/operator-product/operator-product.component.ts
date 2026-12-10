import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { IonContent } from "@ionic/angular/standalone";
import { TenantProductService, commercialPlans } from "@viajes/tenant-config";
import { getSupabaseClient } from "@viajes/supabase-adapter";
import { AuthService } from "../../core/services/auth.service";
import { productError } from "../../core/utils/product-error";

@Component({
  selector: "viajes-operator-product",
  standalone: true,
  imports: [FormsModule, RouterLink, IonContent],
  templateUrl: "./operator-product.component.html",
  styleUrl: "../../shared/operations.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OperatorProductComponent {
  protected readonly product = inject(TenantProductService);
  protected readonly auth = inject(AuthService);
  private readonly client = getSupabaseClient();
  protected readonly plans = commercialPlans;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly team = signal<
    Array<{ id: string; email: string; name: string; role: string }>
  >([]);
  protected name = this.auth.profile()?.tenantId
    ? this.product.config().branding.productName
    : "";
  protected slug = "";
  protected email = this.auth.profile()?.tenantId
    ? this.product.config().branding.contactEmail
    : this.auth.profile()?.email || "";
  protected market = this.product.config().branding.market;
  protected phone = this.product.agency()?.contactPhone || "";
  protected primary = this.product.config().branding.primaryColor;
  protected accent = this.product.config().branding.accentColor;
  protected memberEmail = "";
  protected readonly isOwner = this.auth.profile()?.role === "admin";
  protected readonly portalLink =
    window.location.origin + "/?agencia=" + this.product.agency()?.slug;

  constructor() {
    if (this.isOwner) void this.loadTeam();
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
  protected create(): void {
    void this.action(async () => {
      const { data, error } = await this.client!.rpc("create_agency", {
        p_name: this.name.trim(),
        p_slug: this.slug.trim(),
        p_email: this.email.trim(),
      });
      if (error) throw error;
      window.location.assign(
        "/operator?agencia=" + encodeURIComponent(data.slug),
      );
    }, "Agencia creada.");
  }
  protected save(): void {
    void this.action(async () => {
      const { data, error } = await this.client!.rpc("save_agency", {
        p_name: this.name,
        p_market: this.market,
        p_email: this.email,
        p_phone: this.phone,
        p_primary: this.primary,
        p_accent: this.accent,
      });
      if (error) throw error;
      this.product.applyAgency(data);
    }, "Marca y contacto guardados para todos tus visitantes.");
  }
  protected requestPlan(plan: string): void {
    void this.action(async () => {
      const { error } = await this.client!.rpc("request_plan", {
        p_plan: plan,
      });
      if (error) throw error;
    }, "Solicitud de plan registrada. La plataforma confirmará las condiciones y la activación.");
  }
  protected member(remove = false, email = this.memberEmail): void {
    void this.action(
      async () => {
        const { error } = await this.client!.rpc("manage_team", {
          p_email: email,
          p_remove: remove,
        });
        if (error) throw error;
        this.memberEmail = "";
        await this.loadTeam();
      },
      remove ? "Miembro retirado del equipo." : "Miembro incorporado.",
    );
  }
  private async loadTeam(): Promise<void> {
    const { data, error } = await this.client!.rpc("list_team");
    if (error) {
      this.error.set(productError(error));
      return;
    }
    this.team.set(data);
  }
}
