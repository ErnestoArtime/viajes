import { TravelImageDirective } from "../../shared/travel-image.directive";
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { IonContent } from "@ionic/angular/standalone";
import { TenantProductService } from "@viajes/tenant-config";
import { getSupabaseClient } from "@viajes/supabase-adapter";
import {
  CatalogService,
  ListingRecord,
} from "../../core/services/catalog.service";
import { productError } from "../../core/utils/product-error";

const emptyListing = (): Partial<ListingRecord> => ({
  name: "",
  slug: "",
  category: "hotel",
  max_guests: 2,
  stock: 1,
  published: false,
  location: "",
  province: "",
  description: "",
  image_url: "/placeholder.svg",
  price: 0,
  currency: "USD",
  price_unit: "night",
  amenities: [],
  tags: [],
});
interface Block {
  id: string;
  listing_id: string;
  starts_on: string;
  ends_on: string;
  reason: string;
}
interface Media {
  name: string;
  path: string;
  url: string;
  used: boolean;
}
@Component({
  selector: "viajes-operator-inventory",
  standalone: true,
  imports: [TravelImageDirective, FormsModule, RouterLink, IonContent],
  templateUrl: "./operator-inventory.component.html",
  styleUrl: "../../shared/operations.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OperatorInventoryComponent {
  protected readonly catalog = inject(CatalogService);
  protected readonly product = inject(TenantProductService);
  private readonly client = getSupabaseClient();
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly editing = signal(false);
  protected readonly blocks = signal<Block[]>([]);
  protected readonly media = signal<Media[]>([]);
  protected readonly removeMedia = signal<Media | null>(null);
  protected draft = emptyListing();
  protected amenities = "";
  protected tags = "";
  protected blockListing = "";
  protected blockStart = "";
  protected blockEnd = "";
  protected blockReason = "";
  constructor() {
    void this.loadBlocks();
    void this.loadMedia();
  }
  protected edit(item?: ListingRecord): void {
    this.draft = item ? structuredClone(item) : emptyListing();
    this.amenities = this.draft.amenities?.join(", ") || "";
    this.tags = this.draft.tags?.join(", ") || "";
    this.editing.set(true);
    this.error.set(null);
  }
  protected makeSlug(): void {
    if (!this.draft.id)
      this.draft.slug = (this.draft.name || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
  }
  protected async save(): Promise<void> {
    await this.action(async () => {
      const { error } = await this.client!.rpc("save_listing", {
        p_listing: {
          ...this.draft,
          amenities: this.amenities
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          tags: this.tags
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        },
      });
      if (error) throw error;
      this.editing.set(false);
      await this.catalog.load();
      await this.loadMedia();
    }, "Ficha guardada.");
  }
  protected async upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement,
      file = input.files?.[0];
    if (!file) return;
    const extensions: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };
    if (!extensions[file.type] || file.size > 5 * 1024 * 1024) {
      this.error.set("Selecciona una imagen JPG, PNG o WebP de hasta 5 MB.");
      input.value = "";
      return;
    }
    await this.action(async () => {
      const path =
        this.product.config().tenantId +
        "/" +
        crypto.randomUUID() +
        "." +
        extensions[file.type];
      const { error } = await this.client!.storage.from("agency-media").upload(
        path,
        file,
        { contentType: file.type, upsert: false },
      );
      if (error) throw error;
      const uploaded = new URL(
        this.client!.storage.from("agency-media").getPublicUrl(path).data
          .publicUrl,
      );
      this.draft.image_url = uploaded.pathname.startsWith("/api/storage/")
        ? uploaded.pathname
        : uploaded.href;
      await this.loadMedia();
    }, "Imagen subida al servidor. Guarda la ficha para publicarla.");
    input.value = "";
  }
  private async loadMedia(): Promise<void> {
    const prefix = this.product.config().tenantId;
    const { data, error } = await this.client!.storage.from(
      "agency-media",
    ).list(prefix, {
      limit: 100,
      sortBy: { column: "created_at", order: "desc" },
    });
    if (error) {
      this.error.set(productError(error));
      return;
    }
    this.media.set(
      data
        .filter((item) => item.id)
        .map((item) => {
          const path = prefix + "/" + item.name,
            url =
              this.client!.storage.from("agency-media").getPublicUrl(path).data
                .publicUrl;
          const pathname = new URL(url).pathname;
          return {
            name: item.name,
            path,
            url,
            used: this.catalog
              .records()
              .some(
                (listing) =>
                  new URL(listing.image_url, window.location.origin)
                    .pathname === pathname,
              ),
          };
        }),
    );
  }
  protected async deleteMedia(item: Media): Promise<void> {
    await this.action(async () => {
      if (item.used) throw new Error("image_in_use");
      const { error } = await this.client!.storage.from("agency-media").remove([
        item.path,
      ]);
      if (error) throw error;
      this.removeMedia.set(null);
      await this.loadMedia();
    }, "Imagen no utilizada eliminada del servidor.");
  }
  protected async block(): Promise<void> {
    await this.action(async () => {
      const { error } = await this.client!.rpc("set_availability_block", {
        p_listing: this.blockListing,
        p_start: this.blockStart,
        p_end: this.blockEnd,
        p_reason: this.blockReason,
      });
      if (error) throw error;
      this.blockStart = "";
      this.blockEnd = "";
      this.blockReason = "";
      await this.loadBlocks();
    }, "Fechas bloqueadas.");
  }
  protected async removeBlock(block: Block): Promise<void> {
    await this.action(async () => {
      const { error } = await this.client!.rpc("set_availability_block", {
        p_listing: block.listing_id,
        p_start: block.starts_on,
        p_end: block.ends_on,
        p_reason: block.reason,
        p_id: block.id,
        p_remove: true,
      });
      if (error) throw error;
      await this.loadBlocks();
    }, "Bloqueo retirado.");
  }
  protected listingName(id: string): string {
    return (
      this.catalog.records().find((item) => item.id === id)?.name || "Ficha"
    );
  }
  private async loadBlocks(): Promise<void> {
    const { data, error } = await this.client!.from("availability_blocks")
      .select("*")
      .eq("tenant_id", this.product.config().tenantId)
      .order("starts_on");
    if (error) this.error.set(productError(error));
    else this.blocks.set(data);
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
