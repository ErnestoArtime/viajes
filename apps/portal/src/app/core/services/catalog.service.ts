import { Injectable, computed, inject, signal } from "@angular/core";
import { TravelListing, travelListings } from "@viajes/domain";
import { TenantProductService } from "@viajes/tenant-config";
import { getSupabaseClient } from "@viajes/supabase-adapter";

export interface ListingRecord {
  id: string;
  tenant_id: string;
  slug: string;
  name: string;
  category: TravelListing["category"];
  max_guests: number;
  stock: number;
  published: boolean;
  location: string;
  province: string;
  description: string;
  image_url: string;
  price: number;
  currency: TravelListing["currency"];
  price_unit: TravelListing["priceUnit"];
  amenities: string[];
  tags: string[];
  source_name: string;
}

@Injectable({ providedIn: "root" })
export class CatalogService {
  private readonly client = getSupabaseClient();
  private readonly product = inject(TenantProductService);
  readonly records = signal<ListingRecord[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly listings = computed<TravelListing[]>(() =>
    this.client
      ? this.records()
          .filter((item) => item.published)
          .map((item) => ({
            id: item.id,
            slug: item.slug,
            name: item.name,
            category: item.category,
            location: item.location,
            province: item.province,
            shortDescription: item.description,
            imageUrl: item.image_url,
            rating: 0,
            reviewCount: 0,
            nightlyPrice: Number(item.price),
            currency: item.currency,
            priceUnit: item.price_unit,
            capacity: item.max_guests,
            tags: item.tags,
            amenities: item.amenities,
            manager: this.product.config().branding.productName,
            availabilityLabel: "Bajo solicitud",
            source: {
              sourceName: item.source_name === "demo" ? "demo" : "manual",
              licenseStatus:
                item.source_name === "demo" ? "demo_only" : "allowed",
            },
          }))
      : travelListings,
  );

  async load(): Promise<void> {
    if (!this.client) return;
    this.loading.set(true);
    this.error.set(null);
    this.records.set([]);
    try {
      const tenant = this.product.agency()?.id;
      if (!tenant)
        throw new Error(this.product.error() || "Selecciona una agencia.");
      const { data, error } = await this.client
        .from("listings")
        .select("*")
        .eq("tenant_id", tenant)
        .order("created_at");
      if (error) throw error;
      this.records.set(data as ListingRecord[]);
    } catch {
      this.error.set("No se pudo cargar el catálogo. Inténtalo de nuevo.");
    } finally {
      this.loading.set(false);
    }
  }

  async availableIds(
    start: string,
    end: string,
    guests: number,
    quantity: number,
  ): Promise<string[]> {
    if (!this.client) return this.listings().map((item) => item.id);
    const { data, error } = await this.client.rpc("search_availability", {
      p_tenant: this.product.agency()?.id,
      p_start: start,
      p_end: end,
      p_guests: guests,
      p_quantity: quantity,
    });
    if (error) throw error;
    return data as string[];
  }
}
