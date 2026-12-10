import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import {
  NavigationEnd,
  PRIMARY_OUTLET,
  Router,
  RouterLink,
  RouterLinkActive,
} from "@angular/router";
import { filter, map } from "rxjs";
import {
  IonApp,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonMenu,
  IonMenuButton,
  IonRouterOutlet,
  IonToolbar,
  MenuController,
} from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import {
  arrowForwardOutline,
  bagOutline,
  compassOutline,
  heartOutline,
  homeOutline,
  mapOutline,
  searchOutline,
} from "ionicons/icons";

import {
  FeatureFlagsService,
  TenantProductService,
} from "@viajes/tenant-config";
import { TravelStore } from "./core/services/travel-store.service";
import { AuthService } from "./core/services/auth.service";

@Component({
  selector: "viajes-root",
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    IonApp,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonMenu,
    IonMenuButton,
    IonRouterOutlet,
    IonToolbar,
  ],
  templateUrl: "./app.component.html",
  styleUrl: "./app.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  protected readonly product = inject(TenantProductService);
  protected readonly auth = inject(AuthService);
  protected readonly tenant = inject(TenantProductService).config;
  protected readonly brandInitials = computed(
    () =>
      this.tenant()
        .branding.productName.trim()
        .split(/\s+/u)
        .slice(0, 2)
        .map((word) => Array.from(word)[0] || "")
        .join("")
        .toLocaleUpperCase("es") || "V",
  );
  protected readonly featureFlags = inject(FeatureFlagsService);
  protected readonly travelStore = inject(TravelStore);
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly operatorArea = computed(
    () =>
      this.router.parseUrl(this.url()).root.children[PRIMARY_OUTLET]
        ?.segments[0]?.path === "operator",
  );
  private readonly menu = inject(MenuController);
  constructor() {
    addIcons({
      arrowForwardOutline,
      bagOutline,
      compassOutline,
      heartOutline,
      homeOutline,
      mapOutline,
      searchOutline,
    });
  }
  protected closeMenu(): void {
    void this.menu.close();
  }
}
