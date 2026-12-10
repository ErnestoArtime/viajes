import { Injectable, computed, inject, signal } from "@angular/core";
import {
  getSupabaseClient,
  getSupabaseRuntimeConfig,
} from "@viajes/supabase-adapter";
import { FeatureFlagsService } from "./feature-flags.service";
import {
  CommercialPlanId,
  ProductModuleId,
  TenantProductConfig,
  commercialPlans,
  defaultTenantProductConfig,
  featureFlagsForModules,
} from "./product-catalog.model";

export interface Agency {
  id: string;
  slug: string;
  name: string;
  planId: CommercialPlanId;
  modules: ProductModuleId[];
  subscriptionStatus: "trial" | "active" | "past_due" | "suspended";
  trialEndsAt: string | null;
  isDemo: boolean;
  contactPhone: string | null;
  listingLimit: number;
  teamLimit: number;
  branding: TenantProductConfig["branding"];
}

@Injectable({ providedIn: "root" })
export class TenantProductService {
  private readonly featureFlags = inject(FeatureFlagsService);
  private readonly client = getSupabaseClient();
  private readonly state = signal<TenantProductConfig>(
    structuredClone(defaultTenantProductConfig),
  );
  readonly config = this.state.asReadonly();
  readonly agency = signal<Agency | null>(null);
  readonly error = signal<string | null>(null);
  readonly connected = Boolean(this.client);
  readonly activePlan = computed(
    () =>
      commercialPlans.find((plan) => plan.id === this.config().planId) ??
      commercialPlans[0],
  );
  readonly monthlyAddOnsUsd = computed(() => 0);
  readonly sellingEnabled = computed(() => {
    const agency = this.agency();
    return (
      !this.connected ||
      Boolean(
        agency &&
        (agency.subscriptionStatus === "active" ||
          (agency.subscriptionStatus === "trial" &&
            agency.trialEndsAt &&
            new Date(agency.trialEndsAt) > new Date())),
      )
    );
  });

  constructor() {
    this.syncFlags();
  }

  async initialize(staffTenantId?: string | null): Promise<void> {
    if (!this.client || typeof window === "undefined") return;
    this.error.set(null);
    try {
      const explicit =
        window.location.pathname.startsWith("/operator") ||
        window.location.pathname === "/agencias"
          ? null
          : new URLSearchParams(window.location.search).get("agencia");
      let slug = explicit;
      if (!slug && staffTenantId) {
        const { data, error } = await this.client
          .from("tenants")
          .select("slug")
          .eq("id", staffTenantId)
          .single();
        if (error) throw error;
        slug = data.slug;
      }
      if (!slug) {
        try {
          slug = sessionStorage.getItem("viajes:agency");
        } catch {
          /* Optional browser preference. */
        }
      }
      slug ||= getSupabaseRuntimeConfig().tenantSlug || "viajes-cuba-demo";
      const { data, error } = await this.client.rpc("public_agency", {
        p_slug: slug,
      });
      if (error) throw error;
      if (!data) throw new Error("La agencia no existe. Revisa el enlace.");
      this.applyAgency(data as Agency);
      try {
        sessionStorage.setItem("viajes:agency", slug);
      } catch {
        /* Optional browser preference. */
      }
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? error.message
          : "No se pudo cargar la agencia.",
      );
      this.agency.set(null);
      this.state.update((config) => ({
        ...config,
        tenantId: "",
        enabledModules: [],
      }));
      this.syncFlags();
    }
  }

  applyAgency(agency: Agency): void {
    this.agency.set(agency);
    this.state.set({
      tenantId: agency.id,
      planId: agency.planId,
      enabledModules: agency.modules,
      deploymentTargets: ["web"],
      branding: agency.branding,
    });
    this.syncFlags();
    if (typeof document !== "undefined") {
      document.title = agency.name;
      document.documentElement.style.setProperty(
        "--ion-color-primary",
        agency.branding.primaryColor,
      );
    }
  }

  applyPlan(planId: CommercialPlanId): void {
    if (this.connected) return;
    const plan = commercialPlans.find((item) => item.id === planId);
    if (plan) {
      this.state.update((config) => ({
        ...config,
        planId,
        enabledModules: [...plan.includedModules],
      }));
      this.syncFlags();
    }
  }
  toggleModule(moduleId: ProductModuleId): void {
    if (this.connected || this.activePlan().includedModules.includes(moduleId))
      return;
    this.state.update((config) => ({
      ...config,
      enabledModules: config.enabledModules.includes(moduleId)
        ? config.enabledModules.filter((id) => id !== moduleId)
        : [...config.enabledModules, moduleId],
    }));
    this.syncFlags();
  }
  updateBranding(branding: Partial<TenantProductConfig["branding"]>): void {
    if (!this.connected)
      this.state.update((config) => ({
        ...config,
        branding: { ...config.branding, ...branding },
      }));
  }
  toggleDeploymentTarget(
    _target: TenantProductConfig["deploymentTargets"][number],
  ): void {
    /* Web is the currently deployed channel. */
  }
  reset(): void {
    if (!this.connected) {
      this.state.set(structuredClone(defaultTenantProductConfig));
      this.syncFlags();
    }
  }
  private syncFlags(): void {
    this.featureFlags.updateFlags(
      featureFlagsForModules(this.state().enabledModules),
    );
  }
}
