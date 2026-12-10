import { TravelImageDirective } from "../../shared/travel-image.directive";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { IonContent } from "@ionic/angular/standalone";
import { CatalogService } from "../../core/services/catalog.service";

@Component({
  selector: "viajes-destinations",
  standalone: true,
  imports: [TravelImageDirective, RouterLink, IonContent],
  templateUrl: "./destinations.component.html",
  styleUrl: "./destinations.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DestinationsComponent {
  private readonly catalog = inject(CatalogService);
  protected readonly destinations = computed(() => {
    const grouped = new Map<
      string,
      { name: string; description: string; image: string }
    >();
    for (const listing of this.catalog.listings()) {
      const name = listing.location || listing.province;
      if (name && !grouped.has(name))
        grouped.set(name, {
          name,
          description:
            "Explora las propuestas de nuestra agencia en este destino.",
          image: listing.imageUrl,
        });
    }
    return [...grouped.values()];
  });
}
