import { TravelImageDirective } from "../../shared/travel-image.directive";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { IonButton, IonContent, IonIcon } from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import {
  chevronForwardOutline,
  compassOutline,
  locationOutline,
  searchOutline,
  star,
} from "ionicons/icons";

import { CatalogService } from "../../core/services/catalog.service";
import {
  FeatureFlagsService,
  TenantProductService,
} from "@viajes/tenant-config";

@Component({
  selector: "viajes-home",
  standalone: true,
  imports: [
    TravelImageDirective,
    FormsModule,
    RouterLink,
    IonButton,
    IonContent,
    IonIcon,
  ],
  templateUrl: "./home.component.html",
  styleUrl: "./home.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  protected readonly product = inject(TenantProductService);
  protected readonly featureFlags = inject(FeatureFlagsService);
  protected readonly exploreOptionCount = computed(
    () =>
      1 +
      Number(this.featureFlags.travelerExperience().enabled) +
      Number(this.featureFlags.transport().enabled),
  );
  protected readonly catalog = inject(CatalogService);
  protected readonly listings = computed(() =>
    this.catalog
      .listings()
      .filter((item) => ["hotel", "hostal", "villa"].includes(item.category))
      .slice(0, 8),
  );
  protected destination = "";
  protected guests = 2;

  constructor() {
    addIcons({
      chevronForwardOutline,
      compassOutline,
      locationOutline,
      searchOutline,
      star,
    });
  }
}
