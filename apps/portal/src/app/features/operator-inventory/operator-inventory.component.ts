import { TravelImageDirective } from "../../shared/travel-image.directive";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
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
import {
  isManagedPhotoPath,
  listingMediaPath,
} from "../../core/utils/agency-media";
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
  protected readonly blocksStatus = signal<"loading" | "ready" | "error">("loading");
  private blocksRevision = 0;
  private readonly mediaFiles = signal<Media[]>([]);
  protected readonly mediaStatus = signal<"loading" | "ready" | "error">(
    "loading",
  );
  protected readonly media = computed(() => {
    const linked = new Set(
      this.catalog
        .records()
        .map(({ image_url }) => listingMediaPath(image_url)),
    );
    const checking = this.catalog.loading() || !!this.catalog.error();
    return this.mediaFiles().map((file) => ({
      ...file,
      used: linked.has(file.path),
      verified: !checking && isManagedPhotoPath(file.path),
    }));
  });
  protected readonly removeMedia = signal<Media | null>(null);
  protected draft = emptyListing();
  protected amenities = "";
  protected tags = "";
  protected blockListing = "";
  protected blockStart = "";
  protected blockEnd = "";
  protected blockReason = "";
  ionViewWillEnter(): void {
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
  protected async loadMedia(): Promise<void> {
    const prefix = this.product.config().tenantId;
    this.mediaStatus.set("loading");
    const { data, error } = await this.client!.storage.from(
      "agency-media",
    ).list(prefix, {
      limit: 100,
      sortBy: { column: "created_at", order: "desc" },
    });
    if (error) {
      this.mediaFiles.set([]);
      this.mediaStatus.set("error");
      return;
    }
    this.mediaFiles.set(
      data
        .filter((item) => item.id)
        .map((item) => {
          const path = prefix + "/" + item.name,
            url =
              this.client!.storage.from("agency-media").getPublicUrl(path).data
                .publicUrl;
          return { name: item.name, path, url };
        }),
    );
    this.mediaStatus.set("ready");
  }
  protected async deleteMedia(item: Media): Promise<void> {
    await this.action(async () => {
      const tenant = this.product.agency()?.id;
      if (
        !tenant ||
        !isManagedPhotoPath(item.path) ||
        !item.path.startsWith(tenant + "/")
      )
        throw new Error("media_check_failed");
      if (
        this.editing() &&
        listingMediaPath(this.draft.image_url) === item.path
      )
        throw new Error("image_in_use");
      // Check the saved catalog at the API before removing the file. Local catalog
      // results may be incomplete or stale, especially when two staff share it.
      const check = await this.client!.from("listings")
        .select("id")
        .eq("tenant_id", tenant)
        .like("image_url", "%/object/public/agency-media/" + item.path + "%")
        .limit(1);
      if (check.error) throw new Error("media_check_failed");
      if (check.data.length) {
        this.removeMedia.set(null);
        await this.catalog.load();
        throw new Error("image_in_use");
      }
      const { error } = await this.client!.storage.from("agency-media").remove([
        item.path,
      ]);
      if (error) throw error;
      this.removeMedia.set(null);
      await this.loadMedia();
    }, "Imagen no utilizada eliminada del servidor.");
  }
  protected async block(): Promise<void> {
    if (this.blocksStatus() !== "ready" || !this.blockListing ||
        !this.blockStart || !this.blockEnd || this.blockStart >= this.blockEnd ||
        !this.blockReason.trim()) return;

    const draft = {
      p_listing: this.blockListing,
      p_start: this.blockStart,
      p_end: this.blockEnd,
      p_reason: this.blockReason,
    };
    await this.action(async () => {
      const { error } = await this.client!.rpc("set_availability_block", draft);
      if (error) throw error;
      if (
        draft.p_listing === this.blockListing &&
        draft.p_start === this.blockStart &&
        draft.p_end === this.blockEnd &&
        draft.p_reason === this.blockReason
      ) {
        this.blockStart = "";
        this.blockEnd = "";
        this.blockReason = "";
      }
      await this.loadBlocks();
    }, "Fechas bloqueadas.");
  }
  protected async removeBlock(block: Block): Promise<void> {
    if (this.blocksStatus() !== "ready" || !this.blocks().some((row) => row.id === block.id)) return;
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
  protected async loadBlocks(): Promise<void> {
    const revision = ++this.blocksRevision;
    this.blocksStatus.set("loading");
    try {
      const { data, error } = await this.client!.from("availability_blocks")
        .select("*")
        .eq("tenant_id", this.product.config().tenantId)
        .order("starts_on");
      if (revision !== this.blocksRevision) return;
      if (error) throw error;
      this.blocks.set(data ?? []);
      this.blocksStatus.set("ready");
    } catch {
      if (revision === this.blocksRevision) this.blocksStatus.set("error");
    }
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
