import { AuthService } from "../../core/services/auth.service";
import { TravelImageDirective } from "../../shared/travel-image.directive";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterLink } from "@angular/router";
import { IonButton, IonContent, IonIcon } from "@ionic/angular/standalone";
import { addIcons } from "ionicons";
import { calendarOutline, heartOutline, trashOutline } from "ionicons/icons";
import { formatStayDate, isAccommodation } from "../../core/utils/stay-criteria";
import { TravelStore } from "../../core/services/travel-store.service";

@Component({
  selector: "viajes-trips",
  standalone: true,
  imports: [TravelImageDirective, RouterLink, IonButton, IonContent, IonIcon],
  templateUrl: "./trips.component.html",
  styleUrl: "./trips.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TripsComponent {
  protected readonly formatStayDate = formatStayDate;
  protected readonly isAccommodation = isAccommodation;
  protected readonly priceUnits = {
    night: "noche",
    person: "persona",
    group: "grupo",
    vehicle: "vehículo",
  };
  protected readonly auth = inject(AuthService);
  protected readonly travelStore = inject(TravelStore);
  constructor() {
    addIcons({ calendarOutline, heartOutline, trashOutline });
  }
  protected updateQuantity(id: string, quantity: number): void {
    this.travelStore.updateQuantity(id, quantity);
  }
}
